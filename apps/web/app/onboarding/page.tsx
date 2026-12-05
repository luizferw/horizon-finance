import type { Metadata } from "next";
import { OnboardingWizard } from "./onboarding-wizard";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: `Welcome to ${BRAND_NAME}` };

export default function OnboardingPage() {
  return <OnboardingWizard />;
}
