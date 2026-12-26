import type { ProviderFallback } from "../core/http";

export interface SmsOptInCheck {
  optedIn: boolean;
}

export interface A2p10DlcContext {
  campaignId?: string;
}

export interface SmsInput {
  to: string;
  body: string;
  optIn: SmsOptInCheck;
  a2p10Dlc?: A2p10DlcContext;
}

export interface MmsInput extends SmsInput {
  mediaUrls: readonly string[];
}

export interface SmsResult {
  id: string;
  status: string;
}

export interface SmsAdapter {
  sendSms(input: SmsInput): Promise<SmsResult>;
  sendMms(input: MmsInput): Promise<SmsResult>;
}

export interface PushInput {
  recipientIds?: readonly string[];
  segments?: readonly string[];
  title: string;
  body: string;
}

export interface PushResult {
  id: string;
}

export interface PushAdapter {
  sendPush(input: PushInput): Promise<PushResult>;
}

export interface EmailInput {
  to: string | readonly string[];
  subject: string;
  html?: string;
  text?: string;
}

export interface EmailResult {
  id: string;
}

export interface EmailAdapter {
  sendEmail(input: EmailInput): Promise<EmailResult>;
}

export type SmsFallback = ProviderFallback<SmsInput | MmsInput, SmsResult>;
export type PushFallback = ProviderFallback<PushInput, PushResult>;
export type EmailFallback = ProviderFallback<EmailInput, EmailResult>;
