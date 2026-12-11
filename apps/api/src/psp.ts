import { newId, sha256Hex } from '@aen/shared'
import { config } from './config.ts'

/**
 * FIAT-FIRST payment boundary.
 * The only enabled provider in this build is a clearly labelled sandbox. No card data, no real
 * custody, no stablecoin. A production PSP adapter must implement the same interface after
 * merchant onboarding, KYC/AML review and legal assessment of fund flows.
 */
export interface CreateIntentInput {
  orderId: string
  amountMinor: number
  currency: string
  payerType: string
  payerId: string
  idempotencyKey: string
}

export interface CreateIntentResult {
  providerRef: string
  status: 'succeeded' | 'requires_confirmation'
  checkoutUrl: string | null
}

export interface PayoutInput {
  partyType: string
  partyId: string
  amountMinor: number
  currency: string
  reference: string
}

export interface PspAdapter {
  name: string
  mode: 'sandbox' | 'live'
  createIntent(input: CreateIntentInput): CreateIntentResult
  refund(input: { providerRef: string; amountMinor: number; currency: string }): { providerRef: string; status: 'succeeded' | 'pending' }
  payout(input: PayoutInput): { providerRef: string; status: 'paid' | 'pending' }
}

function ref(prefix: string, ...parts: string[]): string {
  return `${prefix}_${sha256Hex(parts.join(':')).slice(0, 22)}`
}

export const sandboxPsp: PspAdapter = {
  name: 'sandbox_fiat',
  mode: 'sandbox',
  createIntent(input) {
    return {
      providerRef: ref('sbx_pi', input.orderId, input.idempotencyKey),
      status: 'succeeded',
      checkoutUrl: null,
    }
  },
  refund(input) {
    return { providerRef: ref('sbx_rf', input.providerRef, String(input.amountMinor)), status: 'succeeded' }
  },
  payout(input) {
    return { providerRef: ref('sbx_po', input.reference, String(input.amountMinor)), status: 'paid' }
  },
}

/**
 * Manual bank transfer / invoice rail: payment is confirmed by an operator after the fiat lands.
 * Useful for enterprise pilots where card acquiring is not yet available.
 */
export const manualPsp: PspAdapter = {
  name: 'manual_fiat',
  mode: 'sandbox',
  createIntent(input) {
    return { providerRef: ref('man_pi', input.orderId, input.idempotencyKey), status: 'requires_confirmation', checkoutUrl: null }
  },
  refund(input) {
    return { providerRef: ref('man_rf', input.providerRef, String(input.amountMinor)), status: 'pending' }
  },
  payout(input) {
    return { providerRef: ref('man_po', input.reference, String(input.amountMinor)), status: 'pending' }
  },
}

export function getPsp(): PspAdapter {
  return config.psp === 'manual' ? manualPsp : sandboxPsp
}

export function newDisputeEvidenceRef(): string {
  return newId('evd')
}
