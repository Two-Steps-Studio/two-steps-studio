import { NextRequest, NextResponse } from "next/server";
import { getBotSetting } from "@/lib/bot-settings";
import { getProfileId } from "@/lib/profile-id";
import { isMissingRecruitmentSql, typeOfArea, type Application, type Area } from "@/lib/recruitment";
import { applicationSchema } from "@/lib/recruitment-schema";
import { createClient, createServiceClient } from "@/lib/supabase-server";
import { checkRateLimit, getSanitizedClientIp } from "@/lib/api-rate-limit";

const TYPE_META: Record<Application["type"], { title: string; color: number; channelEnvVars: string[] }> = {
  dev: { title: "📋 Nowe zgłoszenie rekrutacyjne", color: 1815228, channelEnvVars: ["DISCORD_RECRUITMENT_CHANNEL_ID"] },
  discord_admin: {
    title: "🛡️ Nowe zgłoszenie rekrutacyjne (Administracja Discordowa)",
    color: 0x5865f2,
    channelEnvVars: ["DISCORD_ADMIN_RECRUITMENT_CHANNEL_ID", "DISCORD_GENERAL_RECRUITMENT_CHANNEL_ID", "DISCORD_RECRUITMENT_CHANNEL_ID"],
  },
};

// Discord rejects an embed (400) if any field value exceeds 1024 chars,
// and none of these free-text fields had a length limit anywhere before.
// Escaped before truncating so an applicant can't use Discord markdown
// (masked links, bold/strikethrough) to make submitted text render as
// something other than plain text in the staff-facing embed.
const escapeMd = (s: string) => s.replace(/([\\`*_~|>\[\]()])/g, '\\$1');
const clip = (s: string) => escapeMd(s).substring(0, 1024);

const AREA_NAME: Record<Area, string> = { games: "Games", records: "Records", films: "Films", dev: "Dev", studio: "Studio", discord: "Discord" };

// The one recruitment form (an open role, or an open application to a
// department; /dev/recruitment redirects here). Posts via the bot's own token,
// not an incoming webhook, so it needs no Discord-side setup beyond an
// optional channel id per type.
export async function POST(request: NextRequest) {
  const ip = getSanitizedClientIp(request);
  const rateLimit = checkRateLimit(`recruitment:${ip}`, "recruitment");
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  try {
    const parsed = applicationSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const body = parsed.data;

    // Persisted first (source of truth) - the Discord post below is now
    // just a best-effort notification on top of this, not the only
    // record of the application. See db/migrations/add-recruitment-applications.sql
    // for why: neither form had any persistence at all before, so a
    // failed Discord post meant the application was gone for good.
    let supabase;
    try {
      supabase = createServiceClient();
    } catch (error) {
      console.error("[Recruitment] Supabase not configured:", error);
      return NextResponse.json({ error: "failed" }, { status: 500 });
    }

    // The role decides the department and the name of the position, not the request.
    let area = body.area;
    let position = body.position;
    if (body.role_id) {
      const { data: role, error } = await supabase
        .from("recruitment_roles").select("area, title_pl").eq("id", body.role_id).eq("open", true).maybeSingle();
      if (error) throw error;
      if (!role) return NextResponse.json({ error: "role_closed" }, { status: 409 });
      area = role.area as Area;
      position = role.title_pl as string;
    }
    if (!area || !position) return NextResponse.json({ error: "invalid" }, { status: 400 });

    const { data: session } = await (await createClient()).auth.getUser();
    const type = typeOfArea(area);
    const row = {
      source: "recruitment", type, position,
      name: body.name, email: body.email, discord: body.discord,
      experience: body.experience, motivation: body.motivation, portfolio: body.portfolio,
    };
    const table = () => supabase.from("recruitment_applications");
    const full = { ...row, area, role_id: body.role_id, locale: body.locale, profile_id: session.user ? getProfileId(session.user) : null };
    let { error: insertError } = await table().insert(full);
    // An account with no profile row yet: the application matters more than the link to it.
    if (insertError?.code === "23503") ({ error: insertError } = await table().insert({ ...full, profile_id: null, role_id: null }));
    // Before add-recruitment-roles.sql: the old columns, with the department in the position.
    if (isMissingRecruitmentSql(insertError)) {
      ({ error: insertError } = await table().insert({ ...row, position: `${AREA_NAME[area]}: ${position}` }));
    }

    if (insertError) {
      console.error("[Recruitment] Insert failed:", insertError.message);
      return NextResponse.json({ error: "failed" }, { status: 500 });
    }

    // Discord notification - best-effort from here on. The application is
    // already safely persisted above, so a Discord hiccup no longer means
    // losing it; staff can still see it via /admin/recruitment.
    try {
      const meta = TYPE_META[type];
      const discordToken = process.env.DISCORD_TOKEN;
      // First configured channel wins - bot_settings (set from /admin/bot's
      // channel picker) takes precedence over the .env var of the same name,
      // so a dedicated channel can be picked without a redeploy.
      const channelIds = await Promise.all(meta.channelEnvVars.map((name) => getBotSetting(name)));
      const channelId = channelIds.find(Boolean);

      if (!discordToken || !channelId) {
        console.error(`[Recruitment] DISCORD_TOKEN or one of [${meta.channelEnvVars.join(", ")}] not set - application saved, notification skipped`);
      } else {
        const embed = {
          title: meta.title,
          color: meta.color,
          fields: [
            { name: "🏝️ Dział", value: AREA_NAME[area], inline: true },
            { name: "👤 Imię lub nick", value: clip(body.name), inline: true },
            { name: "📧 Email", value: clip(body.email), inline: true },
            { name: "💬 Discord", value: clip(body.discord), inline: true },
            { name: "🎯 Czym chce się zajmować", value: clip(position), inline: false },
            { name: "💼 Doświadczenie", value: clip(body.experience), inline: false },
            { name: "❤️ Motywacja", value: clip(body.motivation), inline: false },
          ] as { name: string; value: string; inline: boolean }[],
          timestamp: new Date().toISOString(),
        };

        if (body.portfolio) {
          embed.fields.push({ name: "🔗 Portfolio/Social media", value: clip(body.portfolio), inline: false });
        }

        const discordResponse = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bot ${discordToken}`,
          },
          // Visitor text never pings anyone, even if a field is later moved out of the embed.
          body: JSON.stringify({ embeds: [embed], allowed_mentions: { parse: [] } }),
        });

        if (!discordResponse.ok) {
          console.error("[Recruitment] Discord notification failed (application saved):", await discordResponse.text());
        }
      }
    } catch (notifyError) {
      console.error("[Recruitment] Discord notification error (application saved):", notifyError);
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Error processing recruitment application:", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
