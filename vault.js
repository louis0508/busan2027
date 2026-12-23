'use strict';

/* 家人資訊的加解密。金鑰由解鎖碼以 PBKDF2-SHA256 推導，內容用 AES-256-GCM 加密。
   解鎖碼由 newCode() 隨機產生（16 碼、80 位元），只透過 LINE 傳給家人，不放進 repo。 */
const FamilyVault = (() => {
  const iterations = 600000;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const toBase64 = bytes => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
  const fromBase64 = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));
  const normalize = code => String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');

  async function deriveKey(code, salt, rounds, usage) {
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(normalize(code)), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds },
      material, { name: 'AES-GCM', length: 256 }, false, [usage]
    );
  }

  async function encrypt(data, code) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(code, salt, iterations, 'encrypt');
    const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(data)));
    return { v: 1, iterations, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(sealed)) };
  }

  async function decrypt(file, code) {
    const key = await deriveKey(code, fromBase64(file.salt), file.iterations, 'decrypt');
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(file.iv) }, key, fromBase64(file.data));
    return JSON.parse(new TextDecoder().decode(plain));
  }

  /* 共用行程：由同一組解鎖碼推導出加密金鑰和空間編號，知道其中一個推不回另一個。 */
  async function deriveRoom(code) {
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(normalize(code)), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('busan2027-shared-plan-v1'), iterations }, material, 512));
    return {
      key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
      id: Array.from(bits.slice(32), byte => byte.toString(16).padStart(2, '0')).join('')
    };
  }

  // 編號一起驗證，密文搬到別的編號就打不開。
  async function sealRecord(key, id, value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(id) }, key, new TextEncoder().encode(JSON.stringify(value)));
    return `${toBase64(iv)}.${toBase64(new Uint8Array(sealed))}`;
  }

  async function openRecord(key, id, text) {
    const [iv, data] = text.split('.').map(fromBase64);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(id) }, key, data);
    return JSON.parse(new TextDecoder().decode(plain));
  }

  function newCode() {
    const letters = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => alphabet[byte & 31]).join('');
    return letters.match(/.{4}/g).join('-');
  }

  return { encrypt, decrypt, newCode, normalize, deriveRoom, sealRecord, openRecord };
})();
