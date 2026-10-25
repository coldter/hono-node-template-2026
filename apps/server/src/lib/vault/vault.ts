import {
  hashData,
  LocalEncryptionProvider,
  timingSafeHashCompare,
} from "./local-provider";
import { isValidEnvelope, VaultError } from "./types";
import type {
  EncryptedEnvelope,
  EncryptionProvider,
  ProviderConfig,
  SerializedEnvelope,
  VaultDecryptResult,
  VaultEncryptResult,
  VaultOptions,
  VaultSchema,
} from "./types";

export { VaultError } from "./types";

export type { VaultErrorCode } from "./types";

const createProvider = (config: ProviderConfig): EncryptionProvider => {
  switch (config.provider) {
    case "local": {
      return new LocalEncryptionProvider(config.masterKey, config.keyId);
    }

    case "aws-kms": {
      throw new Error("AWS KMS provider not yet implemented");
    }

    case "gcp-kms": {
      throw new Error("GCP KMS provider not yet implemented");
    }

    case "azure-keyvault": {
      throw new Error("Azure Key Vault provider not yet implemented");
    }

    default: {
      const exhaustiveCheck: never = config;
      throw new Error(`Unknown provider: ${JSON.stringify(exhaustiveCheck)}`);
    }
  }
};

const parseEnvelope = (encrypted: SerializedEnvelope): EncryptedEnvelope => {
  let parsed: unknown;

  try {
    parsed = JSON.parse(encrypted);
  } catch (error) {
    throw new VaultError(
      "Invalid JSON in encrypted envelope",
      "INVALID_ENVELOPE",
      { cause: error }
    );
  }

  if (!isValidEnvelope(parsed)) {
    throw new VaultError("Invalid envelope format", "INVALID_ENVELOPE");
  }

  return parsed;
};

export class Vault {
  private readonly provider: EncryptionProvider;
  private readonly schemas = new Map<string, VaultSchema<unknown>>();

  constructor(config: ProviderConfig) {
    this.provider = createProvider(config);
  }

  static hash(data: string | Buffer): string {
    return hashData(data);
  }

  static verifyHash(data: string | Buffer, expectedHash: string): boolean {
    return timingSafeHashCompare(data, expectedHash);
  }

  registerSchema<T>(schema: VaultSchema<T>): this {
    // SAFETY: the registry is heterogeneous and keyed by schema id; getSchema re-narrows the stored entry to the caller's declared data type for that id.
    this.schemas.set(schema.id, schema as VaultSchema<unknown>);

    return this;
  }

  async encrypt<T>(
    schema: VaultSchema<T>,
    data: T,
    options: VaultOptions = {}
  ): Promise<VaultEncryptResult<T>> {
    try {
      if (schema.validate) {
        schema.validate(data);
      }

      const plaintext = schema.serialize(data);
      const plaintextBuffer = Buffer.from(plaintext, "utf-8");
      const envelope = await this.provider.encrypt(plaintextBuffer);
      const encrypted = JSON.stringify(envelope);
      const hash = hashData(encrypted);

      const result: VaultEncryptResult<T> = {
        data,
        encrypted,
        hash,
      };

      if (options.includeFingerprint && schema.fingerprint) {
        return {
          ...result,
          fingerprint: schema.fingerprint(data),
        };
      }

      return result;
    } catch (error) {
      if (error instanceof VaultError) {
        throw error;
      }

      throw new VaultError(
        `Encryption failed: ${error instanceof Error ? error.message : "Unknown error"}`,
        "ENCRYPTION_FAILED",
        { cause: error }
      );
    }
  }

  async decrypt<T>(
    schema: VaultSchema<T>,
    encrypted: SerializedEnvelope
  ): Promise<VaultDecryptResult<T>> {
    try {
      const envelope = parseEnvelope(encrypted);
      const plaintextBuffer = await this.provider.decrypt(envelope);
      const plaintext = plaintextBuffer.toString("utf-8");
      const data = schema.deserialize(plaintext);

      return {
        data,
        metadata: {
          algorithm: envelope.alg,
          createdAt: new Date(envelope.ts),
          keyId: envelope.kid,
          version: envelope.v,
        },
        schema: schema.id,
      };
    } catch (error) {
      if (error instanceof VaultError) {
        throw error;
      }

      throw new VaultError(
        `Decryption failed: ${error instanceof Error ? error.message : "Unknown error"}`,
        "DECRYPTION_FAILED",
        { cause: error }
      );
    }
  }

  async encryptRaw(data: string | Buffer): Promise<SerializedEnvelope> {
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data, "utf-8");
    const envelope = await this.provider.encrypt(buffer);

    return JSON.stringify(envelope);
  }

  decryptRaw(encrypted: SerializedEnvelope): Promise<Buffer> {
    return Promise.resolve().then(() => {
      const envelope = parseEnvelope(encrypted);

      return this.provider.decrypt(envelope);
    });
  }

  getSchema<T>(schemaId: string): VaultSchema<T> | undefined {
    // SAFETY: registerSchema stores each schema under its own id, so the caller's declared data type is the registered one for this id.
    return this.schemas.get(schemaId) as VaultSchema<T> | undefined;
  }

  isConfigured(): boolean {
    return this.provider.isConfigured();
  }

  getProviderName(): string {
    return this.provider.name;
  }
}

export const createVault = (config: ProviderConfig): Vault => new Vault(config);
