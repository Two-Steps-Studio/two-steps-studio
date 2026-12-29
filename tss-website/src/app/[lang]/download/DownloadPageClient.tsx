'use client';

import Link from "@/components/locale-link";
import { PageHeader } from "@/components/PageHeader";
import { Download, Send } from "lucide-react";
import { toast } from "sonner";
import { SplitSection } from "@/components/SplitSection";
import { Button } from "@/components/ui/button";
import { formatBytes, type DesktopOs, type DesktopRelease } from '@/lib/desktop-release';
import { useLanguage } from '@/hooks/use-translation';

function formatDate(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pl-PL', { dateStyle: 'long' }).format(date);
}

const OS_ORDER: DesktopOs[] = ['windows', 'linux'];

export default function DownloadPageClient({
  initialRelease,
  initialStatus,
}: {
  initialRelease: DesktopRelease | null;
  initialStatus: 'ready' | 'empty' | 'error';
}) {
  const { t, language } = useLanguage();
  const release = initialRelease;
  const status = initialStatus;

  // The phone's own share sheet; a copied link where there is none.
  const sendLink = async () => {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: t.download.cardTitle, url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t.download.linkCopied);
    } catch {
      toast.error(t.download.linkCopyFailed);
    }
  };

  const SYSTEM_REQUIREMENTS = [
    t.download.sysReq1,
    t.download.sysReq2,
    t.download.sysReq3,
    t.download.sysReq4,
    t.download.sysReq5,
  ];

  const FEATURES = [
    { heading: t.download.featuresGroup1Title, items: [t.download.feature1, t.download.feature2, t.download.feature3, t.download.feature4] },
    { heading: t.download.featuresGroup2Title, items: [t.download.feature5, t.download.feature6, t.download.feature7, t.download.feature8] },
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-14 md:gap-16">
      <PageHeader title={t.download.title} lead={t.download.subtitle} scene="download" />

      {/* On a phone the installers are of no use yet. */}
      <section aria-labelledby="download-phone" className="-mt-6 hidden flex-col items-start gap-4 rounded-[var(--radius-card)] bg-ocean-bg p-6 pointer-coarse:flex">
        <div>
          <h2 id="download-phone" className="text-xl">{t.download.phoneTitle}</h2>
          <p className="mt-1">{t.download.phoneText}</p>
        </div>
        <Button size="lg" onClick={sendLink}>
          <Send aria-hidden />
          {t.download.phoneSend}
        </Button>
      </section>

      <section aria-labelledby="download-app" className="glass -mt-4 flex flex-col gap-6 rounded-[var(--radius-card)] p-6 md:-mt-6 md:p-8 pointer-coarse:-mt-8">
        <div>
          <h2 id="download-app" className="text-2xl">{t.download.cardTitle}</h2>
          <p className="mt-1 text-muted-foreground">
            {release ? `${t.download.versionWord} ${release.version}, ${t.download.releasedWord} ${formatDate(release.releasedAt, language)}` : t.download.fallbackDesc}
          </p>
        </div>

        {release ? (
          <div className="grid gap-6 md:grid-cols-2">
            {OS_ORDER.map((os) => {
              const downloads = release.downloads.filter((d) => d.os === os);
              if (downloads.length === 0) return null;
              return (
                <div key={os} className="flex flex-col gap-3">
                  <h3 className="text-base">{t.download.os[os]}</h3>
                  {downloads.map((d, i) => (
                    <Button key={d.format} asChild size="lg" variant={i === 0 ? "default" : "outline"} className="justify-between">
                      <a href={d.url}>
                        <span className="flex items-center gap-2">
                          <Download aria-hidden />
                          {t.download.formats[d.format]}
                        </span>
                        <span className="text-sm font-medium tabular-nums opacity-75">{formatBytes(d.sizeBytes)}</span>
                      </a>
                    </Button>
                  ))}
                </div>
              );
            })}
          </div>
        ) : (
          <div role="status" className="border-t border-[var(--border-color)] pt-5">
            <p className="font-semibold">{status === "empty" ? t.download.noRelease : t.download.fetchError}</p>
            <p className="mt-1 text-muted-foreground">{status === "empty" ? t.download.emptySubtext : t.download.errorSubtext}</p>
          </div>
        )}
      </section>

      <SplitSection id="download-features" title={t.download.featuresTitle}>
        <div className="grid gap-8 sm:grid-cols-2">
          {FEATURES.map(({ heading, items }) => (
            <div key={heading}>
              <h3 className="text-lg">{heading}</h3>
              <ul className="mt-2 divide-y divide-[var(--border-color)]">
                {items.map((item) => <li key={item} className="py-2.5">{item}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </SplitSection>

      <SplitSection id="download-requirements" title={t.download.systemReqTitle}>
        <ul className="divide-y divide-[var(--border-color)]">
          {SYSTEM_REQUIREMENTS.map((requirement) => <li key={requirement} className="py-2.5 first:pt-0">{requirement}</li>)}
        </ul>
      </SplitSection>

      <SplitSection id="download-guide" title={t.download.installGuideTitle}>
        <div className="flex flex-col gap-8">
          <div>
            <h3 className="text-lg">{t.download.installerTitle}</h3>
            <ol className="mt-3 list-decimal space-y-2 pl-6 marker:font-semibold">
              <li>{t.download.installStep1}</li>
              <li>{t.download.installStep2}</li>
              <li>{t.download.installStep3}</li>
              <li>{t.download.installStep4}</li>
              <li>{t.download.installStep5}</li>
            </ol>
          </div>
          <div>
            <h3 className="text-lg">{t.download.linuxTitle}</h3>
            <ul className="mt-3 list-disc space-y-2 pl-6">
              <li>{t.download.linuxStep1}</li>
              <li>{t.download.linuxStep2}</li>
            </ul>
          </div>
          <p className="text-muted-foreground">
            {t.download.footerNote} {t.download.footerContactPrefix}{" "}
            <Link href="/contact" className="font-semibold text-ocean-ink underline underline-offset-4">{t.download.footerContactLink}</Link>.
          </p>
        </div>
      </SplitSection>

      {release && release.notes.length > 0 && (
        <SplitSection id="download-changes" title={t.download.changelogTitle} lead={`${t.download.versionWord} ${release.version}`}>
          {/* The release notes are written once, in English. */}
          {language === "en" ? <ReleaseNotes notes={release.notes} /> : (
            <details>
              <summary className="font-semibold">{t.download.changelogShow}</summary>
              <div className="mt-4"><ReleaseNotes notes={release.notes} /></div>
            </details>
          )}
        </SplitSection>
      )}
    </div>
  );
}

function ReleaseNotes({ notes }: { notes: string[] }) {
  return (
    <ul lang="en" className="list-disc space-y-2 pl-6">
      {notes.map((note) => <li key={note}>{note}</li>)}
    </ul>
  );
}
