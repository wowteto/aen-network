import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
  type KeyObject,
} from 'node:crypto'
import { hashObject, newId, sha256Hex } from '@aen/shared'

export interface KeyPair {
  validatorId: string
  publicKey: string
  privateKey: string
}

export function generateValidatorKey(): KeyPair {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  return {
    validatorId: `val_${sha256Hex(publicKey.export({ type: 'spki', format: 'der' }).toString('base64')).slice(0, 16)}`,
    publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
  }
}

export function validatorIdFor(publicKey: string): string {
  return `val_${sha256Hex(publicKey).slice(0, 16)}`
}

export function publicKeyFromPrivate(privateKeyBase64: string): string {
  const privateKey = createPrivateKey({ key: Buffer.from(privateKeyBase64, 'base64'), format: 'der', type: 'pkcs8' })
  const publicKey = createPublicKey(privateKey)
  return publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
}

export function signHash(privateKeyBase64: string, hash: string): string {
  const key = createPrivateKey({ key: Buffer.from(privateKeyBase64, 'base64'), format: 'der', type: 'pkcs8' })
  return sign(null, Buffer.from(hash, 'utf8'), key).toString('base64')
}

export function verifyHash(publicKeyBase64: string, hash: string, signatureBase64: string): boolean {
  try {
    const key: KeyObject = createPublicKey({ key: Buffer.from(publicKeyBase64, 'base64'), format: 'der', type: 'spki' })
    return verify(null, Buffer.from(hash, 'utf8'), key, Buffer.from(signatureBase64, 'base64'))
  } catch {
    return false
  }
}

export function blockHashOf(header: unknown): string {
  return hashObject(header)
}

export function validatorSetHash(validatorIds: string[]): string {
  return hashObject([...validatorIds].sort())
}

export function newValidatorNodeId(): string {
  return newId('nd', 14)
}
