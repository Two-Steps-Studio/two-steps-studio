import { MetadataRoute } from 'next'
import { createPublicClient } from '@/lib/supabase-server'
import { PLUGIN_INFO } from '@/lib/plugin-info'
import { LOCALES, withLocale } from '@/lib/i18n'

// Dynamic detail pages (projects at /<island>/<slug>, records/music/[id], news/[id],
// records/podcasts/[id]) - the actual majority of the site's indexable
// content - were never queried here, only the static section pages
// below. Missing from the sitemap means no sitemap-driven priority/
// freshness signal, and an unfeatured/older item with few internal links
// pointing at it may simply never get crawled at all.
async function getDynamicUrls(baseUrl: string): Promise<MetadataRoute.Sitemap> {
  try {
    // Cookie-free on purpose: with the cookie client the build-time render
    // threw "Dynamic server usage", the catch below swallowed it, and the
    // sitemap shipped with no projects, tracks or posts at all.
    const supabase = createPublicClient()

    const [projects, tracks, podcasts, news, series] = await Promise.all([
      // Unlisted projects stay out: reachable by link only.
      supabase.from('projects').select('island, slug, updated_at')
        .eq('visibility', 'public'),
      supabase.from('music_tracks').select('id, album, updated_at')
        .eq('visibility', 'public'),
      supabase.from('podcasts').select('id, updated_at')
        .eq('visibility', 'public'),
      supabase.from('news').select('slug, published_at')
        .not('published_at', 'is', null).lte('published_at', new Date().toISOString()),
      supabase.from('podcast_series').select('id, updated_at')
        .eq('visibility', 'public'),
    ])

    // An album page exists for every album name on a public track; its
    // date is the newest of those tracks.
    const albums = new Map<string, string | null>()
    for (const t of tracks.data || []) {
      if (!t.album) continue
      const prev = albums.get(t.album)
      if (prev === undefined || (t.updated_at && (!prev || t.updated_at > prev))) albums.set(t.album, t.updated_at)
    }

    return [
      ...(projects.data || []).map((p) => ({
        url: `${baseUrl}/${p.island}/${p.slug}`,
        lastModified: p.updated_at ? new Date(p.updated_at) : new Date(),
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      })),
      ...(tracks.data || []).map((t) => ({
        url: `${baseUrl}/records/music/${t.id}`,
        lastModified: t.updated_at ? new Date(t.updated_at) : new Date(),
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      })),
      ...(podcasts.data || []).map((p) => ({
        url: `${baseUrl}/records/podcasts/${p.id}`,
        lastModified: p.updated_at ? new Date(p.updated_at) : new Date(),
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      })),
      ...[...albums].map(([album, updated]) => ({
        url: `${baseUrl}/records/music/album/${encodeURIComponent(album)}`,
        lastModified: updated ? new Date(updated) : new Date(),
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      })),
      ...(series.data || []).map((s) => ({
        url: `${baseUrl}/records/podcasts/series/${s.id}`,
        lastModified: s.updated_at ? new Date(s.updated_at) : new Date(),
        changeFrequency: 'weekly' as const,
        priority: 0.6,
      })),
      ...(news.data || []).map((n) => ({
        url: `${baseUrl}/journal/${n.slug}`,
        lastModified: n.published_at ? new Date(n.published_at) : new Date(),
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      })),
    ]
  } catch (error) {
    console.error('[sitemap] dynamic URL fetch failed:', error)
    return []
  }
}

// Rebuilt at most once an hour, so new projects show up without a deploy.
export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://twostepsstudio.gg'
  const today = new Date()

  const staticUrls: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: today,
      changeFrequency: 'weekly' as const,
      priority: 1,
    },
    {
      url: `${baseUrl}/journal`,
      lastModified: today,
      changeFrequency: 'daily' as const,
      priority: 0.9,
    },
    {
      url: `${baseUrl}/collaborate`,
      lastModified: today,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    },
    {
      url: `${baseUrl}/community`,
      lastModified: today,
      changeFrequency: 'daily' as const,
      priority: 0.7,
    },
    {
      url: `${baseUrl}/games`,
      lastModified: today,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    },
    {
      url: `${baseUrl}/records`,
      lastModified: today,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    },
    {
      url: `${baseUrl}/studio`,
      lastModified: today,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    },
    {
      url: `${baseUrl}/films`,
      lastModified: today,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: today,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    },
    {
      url: `${baseUrl}/dev`,
      lastModified: today,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    },
    // /dev/services is hidden for now (kenic, 2026-12-09) - not listed.
    {
      url: `${baseUrl}/dev/tools`,
      lastModified: today,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    },
    {
      url: `${baseUrl}/dev/about`,
      lastModified: today,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    },
    {
      url: `${baseUrl}/games/about`,
      lastModified: today,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    },
    {
      url: `${baseUrl}/records/beats`,
      lastModified: today,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    },
    {
      url: `${baseUrl}/records/plugins`,
      lastModified: today,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    },
    ...Object.keys(PLUGIN_INFO).map((slug) => ({
      url: `${baseUrl}/records/plugins/${slug}`,
      lastModified: today,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
    {
      url: `${baseUrl}/records/music`,
      lastModified: today,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    },
    {
      url: `${baseUrl}/records/podcasts`,
      lastModified: today,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    },
    {
      url: `${baseUrl}/recruitment`,
      lastModified: today,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    },
    {
      url: `${baseUrl}/download`,
      lastModified: today,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: today,
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    },
    {
      url: `${baseUrl}/terms/regulations`,
      lastModified: today,
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: today,
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    },
  ]

  const dynamicUrls = await getDynamicUrls(baseUrl)

  // Every page exists once per language (/pl/..., /en/...); each entry
  // lists its translations so search engines connect them (hreflang).
  return [...staticUrls, ...dynamicUrls].flatMap((entry) => {
    const path = entry.url.slice(baseUrl.length) || '/'
    const languages = Object.fromEntries(LOCALES.map((l) => [l, `${baseUrl}${withLocale(path, l)}`]))
    return LOCALES.map((l) => ({ ...entry, url: languages[l], alternates: { languages } }))
  })
}
