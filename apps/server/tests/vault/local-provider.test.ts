import { describe, expect, it } from "vitest";

import {
  createVault,
  generateMasterKey,
  LocalEncryptionProvider,
  VaultError,
} from "@/lib/vault";

const MASTER_KEY = generateMasterKey();
const MALFORMED_KEY_MESSAGE = /64 characters/u;
const AUTHENTICATION_FAILURE_MESSAGE = /unable to authenticate data/iu;

describe(LocalEncryptionProvider, () => {
  it("should round-trip plaintext and stamp the envelope with the key id", async () => {
    const provider = new LocalEncryptionProvider(MASTER_KEY, "test-key");

    const envelope = await provider.encrypt(
      Buffer.from("super-secret-value", "utf-8")
    );

    const decrypted = await provider.decrypt(envelope);

    expect(decrypted.toString("utf-8")).toBe("super-secret-value");
    expect(envelope.alg).toBe("aes-256-gcm");
    expect(envelope.kid).toBe("test-key");
  });

  it("should reject malformed keys, wrong master keys, and tampered ciphertext", async () => {
    expect(() => new LocalEncryptionProvider("too-short")).toThrow(
      MALFORMED_KEY_MESSAGE
    );

    const provider = new LocalEncryptionProvider(MASTER_KEY, "test-key");

    const envelope = await provider.encrypt(
      Buffer.from("super-secret-value", "utf-8")
    );

    const otherProvider = new LocalEncryptionProvider(generateMasterKey());

    await expect(otherProvider.decrypt(envelope)).rejects.toThrow(
      AUTHENTICATION_FAILURE_MESSAGE
    );

    const combined = Buffer.from(envelope.ct, "base64");
    const lastIndex = combined.length - 1;
    const lastByte = combined[lastIndex];

    if (lastByte === undefined) {
      throw new Error("unexpected empty ciphertext");
    }

    // oxlint-disable-next-line no-bitwise -- intentional single-bit flip to trip the GCM auth tag
    combined[lastIndex] = lastByte ^ 0x01;

    await expect(
      provider.decrypt({ ...envelope, ct: combined.toString("base64") })
    ).rejects.toThrow(AUTHENTICATION_FAILURE_MESSAGE);
  });
});

describe("Vault", () => {
  it("should round-trip via encryptRaw and wrap an invalid envelope in VaultError", async () => {
    const vault = createVault({ masterKey: MASTER_KEY, provider: "local" });

    const encrypted = await vault.encryptRaw("hello");
    const decrypted = await vault.decryptRaw(encrypted);

    expect(decrypted.toString("utf-8")).toBe("hello");

    await expect(vault.decryptRaw("not-json")).rejects.toBeInstanceOf(
      VaultError
    );
  });
});
