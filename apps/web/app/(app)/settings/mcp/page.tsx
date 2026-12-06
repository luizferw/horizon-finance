import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/app-shell/page-header";
import { listMcpTokens } from "@/modules/agent/mcp-tokens";
import { formatDate } from "@/lib/format";
import { McpTokenManager } from "./mcp-token-manager";

export const metadata: Metadata = { title: "MCP access" };

export default async function McpSettingsPage() {
  const user = await requireUser();
  const mcpEnabled = env().HORIZON_MCP_ENABLED;
  if (!mcpEnabled) notFound();
  const tokens = await listMcpTokens(user.id);

  return (
    <>
      <PageHeader
        back={{ href: "/settings", label: "Settings" }}
        title="MCP access"
        description="Scoped tokens for external MCP clients"
      />
      <main className="mx-auto w-full max-w-3xl space-y-10 px-4 py-6 md:px-8 md:py-8">
        <section>
          <McpTokenManager
            tokens={tokens.map((t) => ({
              id: t.id,
              name: t.name,
              scopes: t.scopes,
              lastUsedAt: t.lastUsedAt ? formatDate(t.lastUsedAt.toISOString().slice(0, 10)) : null,
              revoked: !!t.revokedAt,
            }))}
            mcpEnabled={mcpEnabled}
          />
        </section>
      </main>
    </>
  );
}
