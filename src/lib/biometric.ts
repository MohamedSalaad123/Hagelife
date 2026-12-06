import { apiRequest } from './api.ts';
import type { LanguageCode, UserProfile, UserSettings } from '../types/index.ts';

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const normalized = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export interface BiometricSupportStatus {
  supported: boolean;
  platformAvailable: boolean;
  inIframe: boolean;
}

export async function getBiometricSupportStatus(): Promise<BiometricSupportStatus> {
  const inIframe = typeof window !== 'undefined' && window.self !== window.top;
  if (
    typeof window === 'undefined' ||
    typeof window.PublicKeyCredential === 'undefined' ||
    !navigator.credentials ||
    !window.isSecureContext
  ) {
    return { supported: false, platformAvailable: false, inIframe };
  }
  try {
    const platformAvailable =
      await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    return { supported: true, platformAvailable, inIframe };
  } catch {
    return { supported: true, platformAvailable: false, inIframe };
  }
}

function mapWebAuthnError(err: unknown, language: LanguageCode): Error {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError') {
      return new Error(
        language === 'so'
          ? 'Xaqiijinta suulka waa la joojiyay ama daaqaddan ayaa xannibtay.'
          : 'Fingerprint verification was cancelled or blocked in this window.'
      );
    }
    if (err.name === 'SecurityError') {
      return new Error(
        language === 'so'
          ? 'Qalabkan ama daaqadda hadda furan ma oggola furaha suulka (ku fur tab buuxa ama HTTPS).'
          : 'Biometric passkeys are restricted in this embedded frame. Open the app in a full browser tab or installed app.'
      );
    }
    if (err.name === 'NotSupportedError') {
      return new Error(
        language === 'so'
          ? 'Qalabkani ma taageerayo furaha suulka (Fingerprint/Biometrics).'
          : 'This device or browser does not support platform fingerprint unlock.'
      );
    }
    if (err.name === 'InvalidStateError') {
      return new Error(
        language === 'so'
          ? 'Suulkan horay ayuu ugu diiwaangashanaa akoonkan.'
          : 'This device fingerprint is already registered to your account.'
      );
    }
  }
  return err instanceof Error
    ? err
    : new Error(language === 'so' ? 'Furiitaanka suulka wuu fashilmay.' : 'Biometric verification failed.');
}

interface RegisterOptionsResponse {
  challenge: string;
  rp: { name: string; id: string };
  user: { id: string; name: string; displayName: string };
  pubKeyCredParams: PublicKeyCredentialParameters[];
  timeout: number;
  attestation: AttestationConveyancePreference;
  authenticatorSelection: AuthenticatorSelectionCriteria;
  excludeCredentials?: Array<{ type: 'public-key'; id: string }>;
}

export async function enrollPlatformBiometric(
  language: LanguageCode,
  deviceName?: string
): Promise<{ ok: boolean; user: UserProfile; settings?: UserSettings }> {
  const status = await getBiometricSupportStatus();
  if (!status.supported) {
    throw new Error(
      language === 'so'
        ? 'Browser-kani ma taageerayo furiitaanka suulka (WebAuthn).'
        : 'This browser does not support fingerprint / biometric unlock.'
    );
  }

  const opts = await apiRequest<RegisterOptionsResponse>('/api/auth/biometric/register-options', {
    method: 'POST',
  });

  try {
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: base64UrlToUint8Array(opts.challenge),
        rp: opts.rp,
        user: {
          id: base64UrlToUint8Array(opts.user.id),
          name: opts.user.name,
          displayName: opts.user.displayName,
        },
        pubKeyCredParams: opts.pubKeyCredParams,
        timeout: opts.timeout,
        attestation: opts.attestation,
        authenticatorSelection: opts.authenticatorSelection,
        excludeCredentials: (opts.excludeCredentials || []).map((c) => ({
          type: 'public-key',
          id: base64UrlToUint8Array(c.id),
        })),
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      throw new Error(
        language === 'so' ? 'Diiwaangelinta suulka lama dhammaystirin.' : 'Fingerprint enrollment cancelled.'
      );
    }

    const response = credential.response as AuthenticatorAttestationResponse;
    return await apiRequest<{ ok: boolean; user: UserProfile; settings?: UserSettings }>(
      '/api/auth/biometric/register-verify',
      {
        method: 'POST',
        body: JSON.stringify({
          clientDataJSON: bufferToBase64Url(response.clientDataJSON),
          attestationObject: bufferToBase64Url(response.attestationObject),
          deviceName: deviceName || navigator.platform || 'Device Fingerprint',
        }),
      }
    );
  } catch (err) {
    throw mapWebAuthnError(err, language);
  }
}

interface UnlockOptionsResponse {
  challenge: string;
  rpId: string;
  timeout: number;
  userVerification: UserVerificationRequirement;
  allowCredentials: Array<{ type: 'public-key'; id: string }>;
}

export async function authenticatePlatformBiometric(
  language: LanguageCode
): Promise<{ ok: boolean; user: UserProfile }> {
  const status = await getBiometricSupportStatus();
  if (!status.supported) {
    throw new Error(
      language === 'so'
        ? 'Browser-kani ma taageerayo furiitaanka suulka. Fadlan adeegso PIN ama furaha sirta.'
        : 'This browser does not support fingerprint unlock. Please use your PIN or password.'
    );
  }

  const opts = await apiRequest<UnlockOptionsResponse>('/api/auth/biometric/unlock-options', {
    method: 'POST',
  });

  try {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: base64UrlToUint8Array(opts.challenge),
        rpId: opts.rpId,
        timeout: opts.timeout,
        userVerification: opts.userVerification,
        allowCredentials: opts.allowCredentials.map((c) => ({
          type: 'public-key',
          id: base64UrlToUint8Array(c.id),
        })),
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      throw new Error(
        language === 'so' ? 'Furiitaanka suulka waa la joojiyay.' : 'Fingerprint verification cancelled.'
      );
    }

    const response = assertion.response as AuthenticatorAssertionResponse;
    return await apiRequest<{ ok: boolean; user: UserProfile }>('/api/auth/biometric/unlock-verify', {
      method: 'POST',
      body: JSON.stringify({
        credentialId: bufferToBase64Url(assertion.rawId),
        clientDataJSON: bufferToBase64Url(response.clientDataJSON),
        authenticatorData: bufferToBase64Url(response.authenticatorData),
        signature: bufferToBase64Url(response.signature),
      }),
    });
  } catch (err) {
    throw mapWebAuthnError(err, language);
  }
}
