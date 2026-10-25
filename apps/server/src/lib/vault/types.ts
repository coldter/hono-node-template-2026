import { z } from "zod";

export type VaultErrorCode =
  | "ENCRYPTION_FAILED"
  | "DECRYPTION_FAILED"
  | "VALIDATION_FAILED"
  | "INVALID_ENVELOPE"
  | "PROVIDER_ERROR"
  | "SCHEMA_MISMATCH";

export class VaultError extends Error {
  readonly code: VaultErrorCode;
  override readonly cause?: Error;

  constructor(
    message: string,
    code: VaultErrorCode,
    options?: { cause?: unknown }
  ) {
    super(message, options?.cause ? { cause: options.cause } : undefined);
    this.name = "VaultError";
    this.code = code;
  }
}

export interface EncryptedEnvelope {
  readonly alg: "aes-256-gcm";

  readonly ct: string;
  readonly kid?: string;
  readonly ts: number;
  readonly v: 1;
}

const encryptedEnvelopeSchema = z.object({
  alg: z.literal("aes-256-gcm"),
  ct: z.string(),
  kid: z.string().optional(),
  ts: z.number(),
  v: z.literal(1),
}) satisfies z.ZodType<EncryptedEnvelope>;

export type SerializedEnvelope = string;

export interface VaultSchema<T> {
  readonly description: string;
  deserialize: (plaintext: string) => T;
  fingerprint?: (data: T) => string;

  readonly id: string;
  serialize: (data: T) => string;
  validate?: (data: T) => void;
}

export interface EncryptionProvider {
  decrypt: (envelope: EncryptedEnvelope) => Promise<Buffer>;
  encrypt: (plaintext: Buffer) => Promise<EncryptedEnvelope>;
  getKeyId: () => string | undefined;
  isConfigured: () => boolean;
  readonly name: string;
}

export interface VaultEncryptResult<T> {
  readonly data: T;
  readonly encrypted: SerializedEnvelope;
  readonly fingerprint?: string;

  readonly hash: string;
}

export interface VaultDecryptResult<T> {
  readonly data: T;
  readonly metadata: {
    readonly version: number;
    readonly algorithm: string;
    readonly keyId?: string;
    readonly createdAt: Date;
  };
  readonly schema: string;
}

export interface LocalProviderConfig {
  readonly keyId?: string;

  readonly masterKey: string;
  readonly provider: "local";
}

export interface AwsKmsProviderConfig {
  readonly keyArn: string;
  readonly provider: "aws-kms";
  readonly region: string;
}

export interface GcpKmsProviderConfig {
  readonly keyName: string;
  readonly provider: "gcp-kms";
}

export interface AzureKeyVaultProviderConfig {
  readonly keyName: string;
  readonly provider: "azure-keyvault";

  readonly vaultUrl: string;
}

export type ProviderConfig =
  | LocalProviderConfig
  | AwsKmsProviderConfig
  | GcpKmsProviderConfig
  | AzureKeyVaultProviderConfig;

export interface VaultOptions {
  includeFingerprint?: boolean;
}

export const isLocalConfig = (
  config: ProviderConfig
): config is LocalProviderConfig => config.provider === "local";

export const isAwsKmsConfig = (
  config: ProviderConfig
): config is AwsKmsProviderConfig => config.provider === "aws-kms";

export const isGcpKmsConfig = (
  config: ProviderConfig
): config is GcpKmsProviderConfig => config.provider === "gcp-kms";

export const isAzureKeyVaultConfig = (
  config: ProviderConfig
): config is AzureKeyVaultProviderConfig =>
  config.provider === "azure-keyvault";

export const isValidEnvelope = (value: unknown): value is EncryptedEnvelope =>
  encryptedEnvelopeSchema.safeParse(value).success;
