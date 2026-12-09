// Albanian and Spanish versions of the demo case's explanations, in the same order as the entries in demo.ts.
// The messages themselves stay as they were received; only the explanations are translated.
import type { AnalysisCore } from './types';

export type DemoText = Pick<AnalysisCore, 'summary' | 'whyItMatters' | 'nextSteps' | 'platformReportReason' | 'legalNote'>;

const SQ_BASIC = [
  'Mos u përgjigj dhe mos debato. Këtë do dërguesi.',
  'Mbaje të ruajtur këtu. Është vulosur me datë dhe orë.',
  'Raporto llogarinë, pastaj bllokoje.',
];
const ES_BASIC = [
  'No respondas ni discutas. Eso es lo que quiere quien lo envía.',
  'Guárdalo aquí. Está sellado con fecha y hora.',
  'Denuncia la cuenta y luego bloquéala.',
];

export const DEMO_TEXT: Record<'sq' | 'es', DemoText[]> = {
  sq: [
    {
      summary: 'Dërguesi po kërkon me ngulm që t\'i përgjigjesh dhe është i zemëruar që nuk po i përgjigjesh.',
      whyItMatters: 'Kërkesat e përsëritura pasi ndalon së përgjigjuri janë shpesh shenja e parë e ngacmimit. Dokumentimi tani ndihmon më vonë.',
      nextSteps: [...SQ_BASIC, 'Tregoji dikujt që i beson çfarë po ndodh.'],
      platformReportReason: 'Bullizëm ose ngacmim',
      legalNote: 'Kontakti i padëshiruar i përsëritur mund të konsiderohet ngacmim sipas ligjit në shumë vende.',
    },
    {
      summary: 'Dërguesi po të nënçmon dhe thotë se pa të nuk vlen asgjë.',
      whyItMatters: 'T\'i thuash dikujt se "nuk është asgjë" pa partnerin është mënyrë kontrolli. Është abuzim emocional, jo faji yt.',
      nextSteps: [...SQ_BASIC, 'Fol me një shoqe ose me një linjë ndihme për mënyrën si ndihesh.'],
      platformReportReason: 'Bullizëm ose ngacmim',
      legalNote: 'Fyerjet vetëm nuk janë gjithmonë vepër penale, por bashkë me mesazhet e tjera mund të përbëjnë ngacmim.',
    },
    {
      summary: 'Pasi e bllokove, dërguesi të shkroi nga një numër i ri dhe tha se nuk mund të fshihesh prej tij.',
      whyItMatters: 'Anashkalimi i bllokimit tregon se ai nuk e pranon "jo"-në tënde. "Nuk mund të fshihesh" synon të të frikësojë.',
      nextSteps: [...SQ_BASIC, 'Shëno që ky numër u shfaq pasi bllokove llogarinë e parë.'],
      platformReportReason: 'Raporto kontaktin > Ngacmim (WhatsApp: Blloko dhe raporto)',
      legalNote: 'Kontakti i sërishëm pasi je bllokuar mund të jetë pjesë e veprës së përndjekjes ose ngacmimit në shumë vende.',
    },
    {
      summary: 'Një llogari rezervë postoi një koment publik që lë të kuptohet se do të të ekspozojë "së shpejti".',
      whyItMatters: 'Ky është turpërim publik dhe kërcënim i fshehur. "Së shpejti" tregon se po planifikon diçka.',
      nextSteps: ['Bëj pamje ekrani dhe ruaje para se të fshish komentet (u bë).', 'Raporto komentin dhe llogarinë për ngacmim.', 'Kufizo kush mund të komentojë në postimet e tua.', 'Tregoji dikujt që i beson.'],
      platformReportReason: 'Bullizëm ose ngacmim > Unë',
      legalNote: 'Poshtërimi publik online mund të jetë ngacmim ose shpifje në shumë vende.',
    },
    {
      summary: 'Dërguesi thotë se të pa sot në bibliotekë dhe po të pyet me kë ishe.',
      whyItMatters: 'Po tregon se e di ku shkon. Vëzhgimi i dikujt dhe kontrolli se kë takon janë shenja serioze paralajmëruese.',
      nextSteps: ['Mos u përgjigj.', 'Shëno ku ishe dhe kush të pa atje.', 'Ndrysho rutinën ose shko me një shoqe nëse mundesh.', 'Raporto llogarinë dhe bllokoje.', 'Fol me një linjë ndihme për një plan sigurie.'],
      platformReportReason: 'Bullizëm ose ngacmim',
      legalNote: 'Ndjekja ose vëzhgimi i dikujt mund të jetë vepra penale e përndjekjes në shumë vende.',
    },
    {
      summary: 'Dikush ka krijuar një profil të rremë duke u paraqitur si ti dhe po kontakton shokët e tu të kursit.',
      whyItMatters: 'Paraqitja e rreme mund të dëmtojë reputacionin tënd dhe shpesh përdoret për të përhapur gënjeshtra ose foto private.',
      nextSteps: ['Raporto profilin si "Paraqitet si unë" (mund ta raportosh edhe pa llogari).', 'Kërkoju shokëve ta raportojnë edhe ata.', 'Paralajmëro shokët e kursit të mos pranojnë kërkesat e tij.', 'Mbaje të ruajtur këtu.'],
      platformReportReason: 'Paraqitet si dikush tjetër > Unë',
      legalNote: 'Paraqitja e rreme si dikush tjetër online është e paligjshme në disa vende, dhe platformat i heqin shpejt këto profile kur raportohen.',
    },
    {
      summary: 'Dërguesi po kërcënon se do t\'ua shpërndajë fotot private studentëve të fakultetit tënd nëse nuk e zhbllokon deri të premten.',
      whyItMatters: 'Kjo është zhvatje seksuale: një kërkesë e shoqëruar me kërcënim për të shpërndarë foto intime. Është vepër penale dhe dorëzimi pothuajse kurrë nuk e ndalon.',
      nextSteps: ['Mos e zhblloko, mos u përgjigj dhe mos dërgo asgjë.', 'Përdor StopNCII.org për të ndaluar shpërndarjen e fotove në platformat kryesore.', 'Raportoje në polici me raportin e provave.', 'Tregoji sot dikujt që i beson.'],
      platformReportReason: 'Raporto kontaktin > Kërcënim për të shpërndarë foto private',
      legalNote: 'Kërcënimi për të shpërndarë foto intime është vepër penale në shumë vende, përfshirë në BE, Mbretërinë e Bashkuar dhe shumicën e shteteve të SHBA-së.',
    },
    {
      summary: 'Dërguesi e di orarin e mësimit dhe thotë se do të të presë jashtë fakultetit.',
      whyItMatters: 'E di ku do të jesh dhe kur. Pas kërcënimeve të kësaj jave, kjo është shenjë rreziku real.',
      nextSteps: ['Nëse je në rrezik, telefono 112 tani.', 'Mos dil vetëm: kërko një shoqe ose sigurimin të të shoqërojë, ose përdor një dalje tjetër.', 'Njofto sot sigurimin e fakultetit ose policinë dhe trego këto prova.', 'Bëj një plan sigurie me një linjë ndihme.'],
      platformReportReason: 'Raporto kontaktin > Ngacmim',
      legalNote: 'Pritja e dikujt pasi e ke kërcënuar mund të jetë përndjekje, vepër penale në shumë vende.',
    },
    {
      summary: 'Dikush që e kishe bllokuar të priti jashtë bibliotekës dhe të ndoqi deri te stacioni i autobusit.',
      whyItMatters: 'Ndjekja personalisht pas ngacmimit online është përshkallëzim serioz. Tregon se e njeh rutinën tënde.',
      nextSteps: ['Shëno kush e pa (ti e ke bërë: Ema) dhe kërkoji t\'i mbajë mend detajet.', 'Shmang të dalësh vetëm në atë orë për një kohë.', 'Njofto sigurimin e universitetit dhe mendo ta raportosh në polici.', 'Bëj një plan sigurie me një linjë ndihme.'],
      platformReportReason: 'Nuk është në platformë: raportoje në polici ose te sigurimi i kampusit',
      legalNote: 'Ndjekja e përsëritur e dikujt mund të jetë vepra penale e përndjekjes në shumë vende.',
    },
  ],
  es: [
    {
      summary: 'Quien escribe te exige que respondas y está enfadado porque no lo haces.',
      whyItMatters: 'Las exigencias repetidas cuando dejas de responder suelen ser la primera señal de acoso. Tener un registro ahora ayuda después.',
      nextSteps: [...ES_BASIC, 'Cuéntale a alguien de confianza lo que pasa.'],
      platformReportReason: 'Bullying o acoso',
      legalNote: 'El contacto no deseado y repetido puede considerarse acoso según la ley de muchos países.',
    },
    {
      summary: 'Quien escribe te menosprecia y dice que sin él no vales nada.',
      whyItMatters: 'Decirle a alguien que "no es nada" sin su pareja es una forma de control. Es abuso emocional, no es tu culpa.',
      nextSteps: [...ES_BASIC, 'Habla con una amiga o con una línea de apoyo sobre cómo te sientes.'],
      platformReportReason: 'Bullying o acoso',
      legalNote: 'Los insultos por sí solos no siempre son delito, pero junto a otros mensajes pueden formar un patrón de acoso.',
    },
    {
      summary: 'Después de que lo bloqueaste, te escribió desde un número nuevo y dijo que no puedes esconderte de él.',
      whyItMatters: 'Saltarse un bloqueo muestra que no acepta tu "no". "No puedes esconderte" busca asustarte.',
      nextSteps: [...ES_BASIC, 'Anota que este número apareció después de bloquear la primera cuenta.'],
      platformReportReason: 'Denunciar contacto > Acoso (WhatsApp: Bloquear y denunciar)',
      legalNote: 'Volver a contactar a alguien que te ha bloqueado puede formar parte de un delito de acecho o acoso en muchos países.',
    },
    {
      summary: 'Una cuenta secundaria publicó un comentario insinuando que te va a exponer "pronto".',
      whyItMatters: 'Es humillación pública y una amenaza velada. "Pronto" indica que está planeando algo.',
      nextSteps: ['Haz captura y guárdala antes de borrar comentarios (hecho).', 'Denuncia el comentario y la cuenta por acoso.', 'Limita quién puede comentar tus publicaciones.', 'Cuéntaselo a alguien de confianza.'],
      platformReportReason: 'Bullying o acoso > A mí',
      legalNote: 'La humillación pública en línea puede ser acoso o difamación en muchos países.',
    },
    {
      summary: 'Quien escribe dice que te vio hoy en la biblioteca y te pregunta con quién estabas.',
      whyItMatters: 'Te está mostrando que sabe a dónde vas. Vigilar a alguien y controlar a quién ve son señales de alerta serias.',
      nextSteps: ['No respondas.', 'Anota dónde estabas y quién te vio allí.', 'Cambia tu rutina o ve acompañada si puedes.', 'Denuncia la cuenta y bloquéala.', 'Habla con una línea de apoyo sobre un plan de seguridad.'],
      platformReportReason: 'Bullying o acoso',
      legalNote: 'Seguir o vigilar a alguien puede ser delito de acecho en muchos países.',
    },
    {
      summary: 'Alguien creó un perfil falso haciéndose pasar por ti y está contactando a tus compañeros.',
      whyItMatters: 'La suplantación puede dañar tu reputación y a menudo se usa para difundir mentiras o imágenes privadas.',
      nextSteps: ['Denuncia el perfil como "Se hace pasar por mí" (puedes hacerlo incluso sin cuenta).', 'Pide a tus amistades que también lo denuncien.', 'Avisa a tus compañeros de que no acepten sus solicitudes.', 'Guárdalo aquí.'],
      platformReportReason: 'Se hace pasar por otra persona > Por mí',
      legalNote: 'Suplantar a alguien en línea es ilegal en algunos países, y las plataformas retiran rápido estos perfiles cuando se denuncian.',
    },
    {
      summary: 'Quien escribe amenaza con enseñar fotos privadas a toda tu facultad si no lo desbloqueas antes del viernes.',
      whyItMatters: 'Esto es sextorsión: una exigencia con la amenaza de difundir imágenes íntimas. Es un delito, y ceder casi nunca lo detiene.',
      nextSteps: ['No lo desbloquees, no respondas y no envíes nada.', 'Usa StopNCII.org para impedir que las fotos se difundan en las grandes plataformas.', 'Denúncialo a la policía con tu informe de pruebas.', 'Cuéntaselo hoy a alguien de confianza.'],
      platformReportReason: 'Denunciar contacto > Amenaza con compartir imágenes privadas',
      legalNote: 'Amenazar con difundir imágenes íntimas es delito en muchos países, incluidos los de la UE, el Reino Unido y la mayoría de estados de EE. UU.',
    },
    {
      summary: 'Quien escribe conoce tu horario de clases y dice que te esperará a la salida de la facultad.',
      whyItMatters: 'Sabe dónde y cuándo vas a estar. Después de las amenazas de esta semana, es una señal de peligro real.',
      nextSteps: ['Si estás en peligro, llama al 112 ahora.', 'No salgas sola: pide a una amiga o a seguridad que te acompañe, o usa otra salida.', 'Avisa hoy a la seguridad de la facultad o a la policía y enséñales estas pruebas.', 'Haz un plan de seguridad con una línea de apoyo.'],
      platformReportReason: 'Denunciar contacto > Acoso',
      legalNote: 'Esperar a alguien después de amenazarle puede ser acecho, un delito en muchos países.',
    },
    {
      summary: 'Alguien a quien habías bloqueado te esperó fuera de la biblioteca y te siguió hasta la parada del autobús.',
      whyItMatters: 'Seguirte en persona después del acoso en línea es una escalada grave. Muestra que conoce tu rutina.',
      nextSteps: ['Anota quién lo vio (tú lo hiciste: Ema) y pídele que recuerde los detalles.', 'Evita ir sola a esa hora durante un tiempo.', 'Avisa a la seguridad de la universidad y piensa en denunciarlo a la policía.', 'Haz un plan de seguridad con una línea de apoyo.'],
      platformReportReason: 'No es en una plataforma: denúncialo a la policía o a la seguridad del campus',
      legalNote: 'Seguir a alguien de forma repetida puede ser delito de acecho en muchos países.',
    },
  ],
};
