import { existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'

const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const REPO_ROOT = resolve(APP_DIR, '..', '..')

function loadEnv(path: string): void {
  if (!existsSync(path)) return
  try {
    process.loadEnvFile(path)
  } catch {
    /* ignore malformed env */
  }
}

loadEnv(resolve(REPO_ROOT, '.env'))
loadEnv(resolve(APP_DIR, '.env'))

function envString(key: string, fallback: string): string {
  const value = process.env[key]
  return value === undefined || value === '' ? fallback : value
}

function envInt(key: string, fallback: number): number {
  const raw = process.env[key]
  if (!raw) return fallback
  const parsed = Number.parseInt(raw, 10)
  return Number.isFinite(parsed) ? parsed : fallback
}

function envBool(key: string, fallback: boolean): boolean {
  const raw = process.env[key]
  if (raw === undefined || raw === '') return fallback
  return raw === 'true' || raw === '1' || raw === 'yes'
}

export const config = {
  version: '5.1.0',
  demoMode: envBool('AEN_DEMO_MODE', true),
  dbPath: process.env.AEN_DB_PATH
    ? resolve(REPO_ROOT, process.env.AEN_DB_PATH)
    : resolve(APP_DIR, 'data', 'aen.db'),
  apiPort: envInt('AEN_API_PORT', 8787),
  webOrigin: envString('AEN_WEB_ORIGIN', 'http://localhost:3000'),
  apiUrl: envString('AEN_API_URL', 'http://127.0.0.1:8787'),
  psp: envString('AEN_PSP', 'sandbox'),
  platformFeeBps: envInt('AEN_PLATFORM_FEE_BPS', 1000),
  platformFeeBpsA2A: envInt('AEN_PLATFORM_FEE_BPS_A2A', 500),
  minFeeMinor: envInt('AEN_MIN_FEE_MINOR', 50),
  chainMode: envString('AEN_CHAIN_MODE', 'local-notary'),
  chainAutoSealEvents: envInt('AEN_CHAIN_AUTO_SEAL_EVENTS', 12),
  relayerSponsorsGas: envBool('AEN_RELAYER_SPONSORS_GAS', true),
  sessionDays: 7,
  otpTtlMinutes: 10,
  otpPepper: envString('AEN_OTP_PEPPER', randomBytes(32).toString('hex')),
  cookieSecure: envBool('AEN_COOKIE_SECURE', false),
  chainRpcUrl: envString('AEN_CHAIN_RPC', 'http://127.0.0.1:9101'),
  chainRpcUrls: envString('AEN_CHAIN_RPC_URLS', 'http://127.0.0.1:9101,http://127.0.0.1:9102,http://127.0.0.1:9103,http://127.0.0.1:9104')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean),
  chainRpcKey: envString('AEN_CHAIN_RPC_KEY', 'aen-devnet-rpc'),
  chainGovernorKey: envString('AEN_CHAIN_GOVERNOR_KEY', 'aen-devnet-governor'),
  chainPublish: envBool('AEN_CHAIN_PUBLISH', true),
  chainProxy: envBool('AEN_CHAIN_PROXY', true),
  allowTunnelOrigin: envBool('AEN_ALLOW_TUNNEL_ORIGIN', false),
  publicTunnel: envBool('AEN_PUBLIC_TUNNEL', false),
}
