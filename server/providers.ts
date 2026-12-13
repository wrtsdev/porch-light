/**
 * Provider-independent interfaces for AI media generation, payments and CRM.
 * NOTHING here is wired to a live service in Build 001: every adapter is a
 * stub that throws until it is implemented, tested, and authorized by the
 * founder. This keeps Porch Light from depending on any single vendor.
 */

export interface GenerationRequest {
  kind: 'image' | 'video' | 'voice';
  prompt: string;
  referenceAssetIds?: string[];
  aspectRatio?: '9:16' | '16:9' | '1:1';
  durationSec?: number;
  /** Must be explicitly true; adapters refuse to spend credits otherwise. */
  spendAuthorized: boolean;
  maxCredits: number;
}

export interface GenerationJob {
  provider: string;
  externalId: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed';
  creditsCharged?: number;
  outputUrl?: string;
}

export interface MediaGenerationProvider {
  id: 'openart' | 'seedance' | 'kling' | 'veo' | 'minimax' | 'elevenlabs' | string;
  estimateCredits(req: GenerationRequest): Promise<number>;
  submit(req: GenerationRequest): Promise<GenerationJob>;
  poll(externalId: string): Promise<GenerationJob>;
}

export interface PaymentProvider {
  id: 'stripe' | 'apple-iap' | 'google-play' | 'revenuecat';
  /** Server-verified webhook -> idempotent entitlement grant. */
  handleWebhook(rawBody: Buffer, signature: string): Promise<{ userId: string; kind: string; idempotencyKey: string } | null>;
}

export interface CrmProvider {
  id: 'marblism' | string;
  upsertContact(email: string, attrs: Record<string, string>): Promise<void>;
}

class NotImplementedProvider implements MediaGenerationProvider {
  constructor(public id: string) {}
  async estimateCredits(): Promise<number> {
    throw new Error(`${this.id} integration is not implemented. Import finished files manually.`);
  }
  async submit(req: GenerationRequest): Promise<GenerationJob> {
    if (!req.spendAuthorized) throw new Error('Generation spend not authorized by founder.');
    throw new Error(`${this.id} integration is not implemented.`);
  }
  async poll(): Promise<GenerationJob> {
    throw new Error(`${this.id} integration is not implemented.`);
  }
}

export const mediaProviders: Record<string, MediaGenerationProvider> = Object.fromEntries(
  ['openart', 'seedance', 'kling', 'veo', 'minimax', 'elevenlabs'].map((id) => [id, new NotImplementedProvider(id)]),
);
