// RFC 3161 trusted timestamps: build a request, read a response, check it.
// Used by the API function (build) and by the browser and verifier (read, check).
import * as asn1js from 'asn1js';
import * as pkijs from 'pkijs';
import { fromB64, toHex } from './encoding.js';

let engineReady = false;
function ensureEngine() {
  if (engineReady) return;
  pkijs.setEngine('webcrypto', new pkijs.CryptoEngine({ name: 'webcrypto', crypto: globalThis.crypto }));
  engineReady = true;
}

const SHA256_OID = '2.16.840.1.101.3.4.2.1';

/** DER TimeStampReq for a SHA-256 digest, asking the TSA to include its certificate. */
export function buildTimestampRequest(digest: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  if (digest.length !== 32) throw new Error('expected a SHA-256 digest');
  const nonce = globalThis.crypto.getRandomValues(new Uint8Array(8));
  nonce[0] = nonce[0]! & 0x7f; // keep the INTEGER positive
  const req = new pkijs.TimeStampReq({
    version: 1,
    messageImprint: new pkijs.MessageImprint({
      hashAlgorithm: new pkijs.AlgorithmIdentifier({ algorithmId: SHA256_OID }),
      hashedMessage: new asn1js.OctetString({ valueHex: digest }),
    }),
    nonce: new asn1js.Integer({ valueHex: nonce }),
    certReq: true,
  });
  return new Uint8Array(req.toSchema().toBER(false));
}

function parseDer(der: Uint8Array<ArrayBuffer>) {
  const parsed = asn1js.fromBER(der);
  if (parsed.offset === -1) throw new Error('timestamp is not valid DER');
  return parsed.result;
}

export interface TimestampInfo {
  genTime: string;
  imprintHex: string;
  tsaName: string;
}

function commonName(name: pkijs.RelativeDistinguishedNames): string {
  const cn = name.typesAndValues.find((t) => t.type === '2.5.4.3');
  return cn ? String((cn.value as unknown as { valueBlock: { value: unknown } }).valueBlock.value) : '';
}

function readResponse(der: Uint8Array<ArrayBuffer>) {
  const resp = new pkijs.TimeStampResp({ schema: parseDer(der) });
  if (resp.status.status > 1 || !resp.timeStampToken) throw new Error('the timestamp authority did not grant the request');
  const signed = new pkijs.SignedData({ schema: resp.timeStampToken.content });
  const eContent = signed.encapContentInfo.eContent;
  if (!eContent) throw new Error('timestamp token has no TSTInfo');
  const tst = new pkijs.TSTInfo({ schema: parseDer(new Uint8Array(eContent.getValue())) });
  return { resp, signed, tst };
}

export function parseTimestamp(der: Uint8Array<ArrayBuffer>): TimestampInfo {
  const { signed, tst } = readResponse(der);
  const cert = signed.certificates?.find((c): c is pkijs.Certificate => c instanceof pkijs.Certificate);
  const named = tst.tsa?.value instanceof pkijs.RelativeDistinguishedNames ? tst.tsa.value : undefined;
  return {
    genTime: tst.genTime.toISOString(),
    imprintHex: toHex(new Uint8Array(tst.messageImprint.hashedMessage.getValue())),
    tsaName: named ? commonName(named) : cert ? commonName(cert.subject) : '',
  };
}

export function certificateFromPem(pem: string): pkijs.Certificate {
  const b64 = pem.replace(/-----(BEGIN|END) CERTIFICATE-----/g, '').replace(/\s+/g, '');
  return pkijs.Certificate.fromBER(fromB64(b64));
}

export interface TimestampCheck {
  info: TimestampInfo;
  /** The imprint inside the token equals the hash we expected. */
  imprintMatches: boolean;
  /** The TSA's signature over the token is valid and chains to a trusted root. */
  signatureValid: boolean;
  error?: string;
}

/**
 * Checks a timestamp token against the stamped data and the trusted TSA roots.
 * `data` is what was hashed (the canonical seal record); the token holds its SHA-256.
 * Signature problems are reported, not thrown, so the verifier can show what failed.
 */
export async function checkTimestamp(
  tokenB64: string,
  data: Uint8Array<ArrayBuffer>,
  trustedPems: string[],
): Promise<TimestampCheck> {
  ensureEngine();
  const der = fromB64(tokenB64);
  const info = parseTimestamp(der);
  const digest = toHex(await globalThis.crypto.subtle.digest('SHA-256', data));
  const imprintMatches = info.imprintHex.toLowerCase() === digest;
  let signatureValid = false;
  let error: string | undefined;
  try {
    const { signed } = readResponse(der);
    const trustedCerts = trustedPems.map(certificateFromPem);
    // A token may carry a cross-signed copy of a root we already trust (DigiCert does).
    // Drop it, so the chain ends at our trusted copy instead of an untrusted older root.
    const trustedSubjects = new Set(trustedCerts.map((c) => toHex(c.subject.toSchema().toBER(false))));
    signed.certificates = signed.certificates?.filter(
      (c) => !(c instanceof pkijs.Certificate) || !trustedSubjects.has(toHex(c.subject.toSchema().toBER(false))),
    );
    signatureValid = await signed.verify({
      signer: 0,
      trustedCerts,
      checkChain: true,
      data: data.buffer,
    });
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  return { info, imprintMatches, signatureValid, error };
}
