// On-device analysis: keyword patterns in English, Albanian and Spanish.
// Used when the person chooses "on this device only", when AI is not set up, or when it fails.
// It is deliberately cautious: it may miss things, but its explanations stay accurate.
import type { TFunction } from '../i18n';
import type { AnalysisCore, Category, RiskFlag } from './types';

type Rule = { re: RegExp; category?: Category; flag?: RiskFlag; severity: number };

// \b does not work with ë/ç, so patterns use (?:^|[^\p{L}]) style boundaries where needed.
const B = '(?<![\\p{L}])';
const E = '(?![\\p{L}])';
const r = (body: string) => new RegExp(`${B}(?:${body})${E}`, 'iu');

const RULES: Rule[] = [
  // Threats to life / violence
  { re: r("kill you|i'?ll kill|you(?:'re| are) (?:so )?dead|end you|te vras|do të të vras|do të vras|je e vdekur|te voy a matar|te mato|estás muerta"), category: 'threat', flag: 'threat_to_life', severity: 5 },
  { re: r("hurt you|beat you|make you pay|you'?ll regret|you will regret|të rrah|do ta paguash|do pendohesh|te voy a pegar|te vas a arrepentir|me las vas a pagar"), category: 'threat', severity: 4 },
  { re: r('knife|gun|shoot|stab|acid|thik[eë]|arm[eë]|pistolet[eë]?|cuchillo|pistola|disparar|[áa]cido'), category: 'threat', flag: 'mentions_weapon', severity: 5 },
  { re: r("watch your back|you'?ll see what happens|wait and see|ki kujdes|do ta shohësh|do shohësh|ten cuidado|ya verás|vas a ver"), category: 'threat', severity: 4 },
  // Possessive and controlling ("you're mine", "if I can't have you")
  { re: r("you(?:'re| are) mine|you belong to me|if i can'?t have you|no ?one else (?:will|can) have you|je e imja|më përket mua|nëse nuk je e imja|eres m[íi]a|me perteneces|si no eres m[íi]a"), category: 'coercive_control', severity: 3 },
  // Finding her, ruining her life
  { re: r("i(?:'ll| will) find you|i(?:'m| am) going to find you|wherever you go|you(?:'ll| will) be sorry|i(?:'ll| will) ruin (?:your life|you)|make your life (?:hell|a living hell)|do të të gjej|kudo që të shkosh|do të ta shkatërroj jetën|do ta bëj jetën tënde ferr|te voy a encontrar|te encontrar[ée]|vayas donde vayas|te arruinar[ée] la vida|te voy a arruinar|har[ée] tu vida un infierno"), category: 'threat', severity: 4 },
  // Weapons drawn with emoji
  { re: /[🔪🔫🪓🗡]/u, category: 'threat', flag: 'mentions_weapon', severity: 5 },
  { re: r("i know where you (?:live|are|study|work)|outside your (?:house|school|work)|i saw you (?:today|at|with)|i'?m (?:outside|near|coming)|e di ku jeton|e di ku je|të pashë sot|jam jashtë|po vij|sé dónde vives|sé dónde estás|te vi hoy|estoy afuera|voy para all[áa]"), category: 'stalking', flag: 'mentions_location', severity: 4 },
  { re: r("i'?ll be waiting (?:for you )?(?:outside|at|near|by)|waiting outside (?:your|the)|i know (?:when|what time) you (?:finish|leave|get out|get home)|i know you (?:finish|leave|get out|walk)|do të të pres (?:jashtë|te|në)|të pres jashtë|e di kur (?:del|mbaron|kthehesh)|te estar[ée] esperando (?:afuera|fuera|en)|te espero (?:afuera|fuera|en la)|s[ée] a qu[ée] hora sales"), category: 'stalking', flag: 'mentions_location', severity: 5 },
  // Her own account of something that happened offline.
  { re: r("(?:he|she|they) (?:followed|was following|were following) me|followed me (?:home|to)|(?:was|were) waiting (?:for me )?outside|waited (?:for me )?outside|showed up (?:at|outside) my|came to my (?:house|home|school|work|faculty|building)|(?:is|was|keeps) watching me|më ndoqi|më ndiqte|më priste jashtë|më priti jashtë|erdhi (?:te|në) (?:shtëpia|shtëpi|shkolla|shkollë|puna|punë|fakultet)|me sigui[óo]|me estaba esperando|me esper[óo] fuera|apareci[óo] en mi (?:casa|escuela|trabajo|facultad)"), category: 'stalking', flag: 'mentions_location', severity: 4 },
  { re: r('your address|home address|adresa jote|adresën tënde|tu direcci[óo]n'), category: 'doxxing', flag: 'knows_personal_info', severity: 4 },
  { re: r("post your (?:number|address)|everyone will know where|leak your|publish your|do ta publikoj|do t[ëe] nxjerr|voy a publicar tu"), category: 'doxxing', flag: 'knows_personal_info', severity: 4 },
  // Images / sextortion
  { re: r("(?:send|share|post|leak|show) (?:your |the |those |ur )?(?:nudes?|pics?|photos?|pictures?|videos?)(?: to| online| everywhere)?|everyone will see (?:your|the) (?:photos?|pics?|videos?)|do t'?i shpërndaj fotot|do i publikoj fotot|fotot e tua do|voy a (?:subir|pasar|enseñar) tus fotos|todos ver[áa]n tus fotos"), category: 'image_based_abuse', flag: 'threat_to_share_images', severity: 5 },
  { re: r("i (?:still )?have (?:your |the |those |all your )?(?:photos?|pics?|pictures?|videos?|nudes?)|(?:whole|entire) (?:faculty|school|class|university|family|office) (?:will )?sees? (?:them|it|your)|everyone (?:at|in) your (?:school|faculty|class|work) (?:will )?sees?|i kam ende fotot|i kam fotot|gjithë (?:fakulteti|shkolla|klasa|familja) do t'?i shohë|todav[íi]a tengo (?:tus|las) fotos|tengo tus fotos|toda (?:la facultad|la escuela|tu clase|tu familia) (?:las )?ver[áa]"), category: 'image_based_abuse', flag: 'threat_to_share_images', severity: 5 },
  { re: r("(?:unblock|answer|reply to|call) me (?:by|before|until)|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight)|unless you (?:pay|send)|or else|më zhblloko|deri (?:të )?(?:hënën|martën|mërkurën|enjten|premten|shtunën|dielën|nesër)|desbloqu[ée]ame|antes del (?:lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|domingo)|(?:send|pay) (?:me )?(?:\\$|€|money|bitcoin)|you have (?:\\d+|24|48) hours|nëse nuk (?:më )?(?:paguan|dërgon)|përndryshe|ke (?:\\d+) orë|si no me (?:pagas|mandas)|o si no|tienes (?:\\d+) horas"), flag: 'demands_or_ultimatum', severity: 3 },
  { re: r('send (?:me )?(?:nudes?|pics|a pic)|nudes|show me your body|dërgo foto|më dërgo foto|lakuriq|m[áa]ndame fotos|desnuda|p[aá]sale el pack'), category: 'sexual_harassment', severity: 3 },
  // Impersonation / new accounts
  { re: r("fake (?:account|profile) of you|pretending to be you|made an account (?:with|as) you|profil fals|llogari fals|cuenta falsa|perfil falso|haci[eé]ndose pasar por ti"), category: 'impersonation', flag: 'new_account_or_ban_evasion', severity: 4 },
  { re: r("you blocked me|new account|can'?t block me|you can'?t hide|më bllokove|llogari të re|nuk mund të fshihesh|me bloqueaste|cuenta nueva|no te puedes esconder"), category: 'unwanted_contact', flag: 'new_account_or_ban_evasion', severity: 3 },
  { re: r("answer me|why aren'?t you (?:answering|replying)|reply now|pick up|më përgjigju|pse nuk (?:më )?përgjigjesh|contéstame|por qué no (?:me )?contestas"), category: 'unwanted_contact', flag: 'repeated_contact', severity: 2 },
  // Control
  { re: r("give me your password|share your location|who (?:are you|were you) (?:with|talking)|you'?re not allowed|më jep fjalëkalimin|ndaj vendndodhjen|me kë ishe|me kë po flet|dame tu contraseña|comparte tu ubicaci[óo]n|con qui[ée]n estabas"), category: 'coercive_control', severity: 3 },
  // Family
  { re: r("your (?:mom|mum|dad|mother|father|family|brother|sister|boyfriend|friends)|nëna jote|babai yt|familja jote|motra jote|vëllai yt|tu (?:madre|padre|familia|hermana|hermano|novio)"), flag: 'targets_family_or_friends', severity: 3 },
  // Self-harm encouragement
  { re: r("kill yourself|kys|go die|nobody would miss you|vrite|vrit veten|askush nuk do të mërzitej|m[áa]tate|nadie te extrañar[íi]a"), category: 'threat', flag: 'encourages_self_harm', severity: 5 },
  // Insults (deliberately limited; severity 2)
  { re: r('slut|whore|bitch|ugly|stupid|worthless|kurv[eë]|lavire|lavir[eë]|budall[aeë]|e shëmtuar|puta|zorra|fea|est[úu]pida|in[úu]til'), category: 'insult', severity: 2 },
  // Hate
  { re: r('go back to your country|women (?:belong|should) (?:in the kitchen|shut up)|kthehu në vendin tënd|vuelve a tu pa[íi]s'), category: 'hate_speech', severity: 3 },
  // Scam
  { re: r('verify your account|click this link to|gift card|you have won|kliko këtë link|has ganado|tarjeta de regalo'), category: 'scam', severity: 1 },
];

export function analyzeLocally(text: string, t: TFunction, emergencyNumber: string): AnalysisCore {
  const categories = new Set<Category>();
  const flags = new Set<RiskFlag>();
  let severity = 0;
  for (const rule of RULES) {
    if (rule.re.test(text)) {
      if (rule.category) categories.add(rule.category);
      if (rule.flag) flags.add(rule.flag);
      severity = Math.max(severity, rule.severity);
    }
  }
  // Several warning signs together are worse than any one of them.
  if (flags.size >= 2 && severity < 5) severity += 1;
  if (flags.has('targets_family_or_friends') && categories.size === 0) categories.add('threat');
  // A demand backed by a threat to share images is sextortion.
  if (flags.has('threat_to_share_images') && flags.has('demands_or_ultimatum')) {
    categories.add('sextortion');
    severity = 5;
  }
  if (flags.has('demands_or_ultimatum') && categories.size === 0) categories.add('threat');

  const cats = [...categories];
  const urgent = flags.has('threat_to_life') || flags.has('mentions_weapon') || (flags.has('mentions_location') && (categories.has('threat') || severity >= 5));
  const isAbusive = severity >= 2 || cats.length > 0;

  const whyKey = (['threat', 'sextortion', 'image_based_abuse', 'doxxing', 'stalking'] as const).find((c) => categories.has(c));
  const steps: string[] = [];
  if (urgent) steps.push(t('local.step.danger', { number: emergencyNumber }));
  steps.push(t('local.step.dontReply'), t('local.step.keep'));
  if (categories.has('image_based_abuse') || categories.has('sextortion')) steps.push(t('local.step.takedown'));
  steps.push(t('local.step.report'), t('local.step.tell'));

  return {
    isAbusive,
    categories: cats,
    severity: isAbusive ? Math.max(severity, 2) : 0,
    riskFlags: [...flags],
    urgent,
    summary: isAbusive
      ? t('local.summary.found', { list: cats.map((c) => t(`cat.${c}`).toLowerCase()).join(', ') || t('cat.unwanted_contact').toLowerCase() })
      : t('local.summary.none'),
    whyItMatters: isAbusive ? t(whyKey ? `local.why.${whyKey}` : 'local.why.default') : '',
    nextSteps: isAbusive ? steps.slice(0, 5) : [t('local.step.keep'), t('local.step.tell')],
    platformReportReason: t('local.reportReason'),
    legalNote: isAbusive ? t('local.legal') : '',
  };
}
