import type { Message, Messaging } from "firebase-admin/messaging";
import { z } from "zod";

import { env } from "@/env";
import { logger } from "@/lib/logger";

const firebaseServiceAccountSchema = z
  .object({
    client_email: z.email(),
    private_key: z.string(),
    project_id: z.string(),
  })
  .loose();

const firebaseErrorSchema = z.object({ code: z.string() });

interface PushMessage {
  body: string;
  data?: Record<string, string>;
  title: string;
  token: string;
}

interface PushSendResult {
  error?: string;
  invalidToken?: boolean;
  messageId?: string;
  success: boolean;
}

export interface PushProvider {
  send: (message: PushMessage) => Promise<PushSendResult>;
}

const consolePushProvider: PushProvider = {
  send: (message) => {
    logger.info("Console push provider: would send push notification", {
      body: message.body,
      title: message.title,
      token: `${message.token.slice(0, 12)}...`,
      type: message.data?.type,
    });

    return Promise.resolve({
      messageId: `console_${Date.now()}`,
      success: true,
    });
  },
};

class FirebasePushProvider implements PushProvider {
  private messagingInstance: Messaging | null = null;

  private async getMessaging(): Promise<Messaging> {
    if (this.messagingInstance) {
      return this.messagingInstance;
    }

    const [{ initializeApp, cert, getApps }, { getMessaging }] =
      await Promise.all([
        import("firebase-admin/app"),
        import("firebase-admin/messaging"),
      ]);

    if (getApps().length === 0) {
      const serviceAccountKeyBase64 = env.FIREBASE_SERVICE_ACCOUNT_KEY_BASE64;

      if (!serviceAccountKeyBase64) {
        throw new Error(
          "FIREBASE_SERVICE_ACCOUNT_KEY_BASE64 is required for firebase FCM provider"
        );
      }

      let serviceAccount: z.infer<typeof firebaseServiceAccountSchema>;

      try {
        const serviceAccountKey = Buffer.from(
          serviceAccountKeyBase64,
          "base64"
        ).toString("utf-8");

        serviceAccount = firebaseServiceAccountSchema.parse(
          JSON.parse(serviceAccountKey)
        );
      } catch (error) {
        throw new Error(
          "FIREBASE_SERVICE_ACCOUNT_KEY_BASE64 must be a valid base64-encoded Firebase service account JSON with project_id, client_email, and private_key",
          { cause: error }
        );
      }

      initializeApp({
        credential: cert({
          clientEmail: serviceAccount.client_email,
          privateKey: serviceAccount.private_key,
          projectId: serviceAccount.project_id,
        }),
      });
    }

    this.messagingInstance = getMessaging();

    return this.messagingInstance;
  }

  async send(message: PushMessage): Promise<PushSendResult> {
    const messaging = await this.getMessaging();

    try {
      const fcmMessage: Message = {
        data: message.data,
        notification: {
          body: message.body,
          title: message.title,
        },
        token: message.token,
      };

      const messageId = await messaging.send(fcmMessage);

      return { messageId, success: true };
    } catch (error) {
      const parsedError = firebaseErrorSchema.safeParse(error);
      const errorCode = parsedError.success ? parsedError.data.code : undefined;

      const isInvalidToken =
        errorCode === "messaging/registration-token-not-registered" ||
        errorCode === "messaging/invalid-registration-token";

      return {
        error: error instanceof Error ? error.message : String(error),
        invalidToken: isInvalidToken,
        success: false,
      };
    }
  }
}

let pushProvider: PushProvider | null = null;

export const getPushProvider = (): PushProvider => {
  if (pushProvider) {
    return pushProvider;
  }

  if (env.FCM_PROVIDER === "firebase") {
    pushProvider = new FirebasePushProvider();
    logger.info("Firebase push provider initialized");
  } else {
    pushProvider = consolePushProvider;
    logger.info("Console push provider initialized (FCM_PROVIDER=console)");
  }

  return pushProvider;
};
