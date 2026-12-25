// Where the app points and how tss:// links map onto the site. Pure
// functions, unit-tested below.
use url::Url;

/// The site the main window shows. A debug build can point at a local
/// server with TSS_SITE_URL (e.g. http://localhost:5800); a release build
/// always uses the real site.
pub(crate) fn site_url() -> Url {
    if cfg!(debug_assertions) {
        if let Some(url) = std::env::var("TSS_SITE_URL")
            .ok()
            .and_then(|v| Url::parse(&v).ok())
        {
            return url;
        }
    }
    Url::parse("https://twostepsstudio.gg/").expect("a valid URL")
}

/// The page a tss:// link opens on the site, or None for anything else.
///
/// - `tss://auth/callback?code=..&next=/profile` finishes a Discord or
///   Google sign-in that ran in the system browser: the site's own
///   /auth/callback swaps the code for a session, with the PKCE verifier
///   cookie the app's window set when the sign-in started.
/// - `tss://games/pixel-courier` opens /games/pixel-courier.
///
/// Only the path and query are taken from the link, so it can never send
/// the window to another origin.
pub(crate) fn deep_link_target(site: &Url, link: &str) -> Option<Url> {
    let link = Url::parse(link).ok()?;
    if link.scheme() != "tss" {
        return None;
    }
    // In tss://games/x, "games" parses as the host.
    let host = link.host_str().unwrap_or("");
    let path = format!("/{}{}", host, link.path());
    let path = path.trim_end_matches('/');
    if path.split('/').any(|s| s == ".." || s == ".")
        || path.contains('\\')
        || path.starts_with("//")
    {
        return None;
    }
    let mut target = site.clone();
    target.set_path(if path.is_empty() { "/" } else { path });
    target.set_query(link.query());
    target.set_fragment(None);
    Some(target)
}

/// Whether a page belongs in the app window. Everything else (OAuth
/// providers, Stripe, Discord, YouTube) opens in the system browser.
pub(crate) fn is_site_page(site: &Url, url: &Url) -> bool {
    url.origin() == site.origin()
}

/// The language a site path starts with, as the site writes it (/pl, /en).
pub(crate) fn page_language(path: &str) -> Option<&'static str> {
    let first = path.trim_start_matches('/').split('/').next();
    ["pl", "en"].into_iter().find(|l| first == Some(*l))
}

/// The bundled start page: tauri://localhost, or http(s)://tauri.localhost
/// on Windows.
pub(crate) fn is_start_page(url: &Url) -> bool {
    match url.scheme() {
        "tauri" => url.host_str() == Some("localhost"),
        "http" | "https" => url.host_str() == Some("tauri.localhost"),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn site() -> Url {
        Url::parse("https://twostepsstudio.gg/").unwrap()
    }

    #[test]
    fn auth_callback_keeps_code_and_next() {
        let t = deep_link_target(&site(), "tss://auth/callback?code=abc&next=/profile").unwrap();
        assert_eq!(
            t.as_str(),
            "https://twostepsstudio.gg/auth/callback?code=abc&next=/profile"
        );
    }

    #[test]
    fn page_links_open_on_the_site() {
        let t = deep_link_target(&site(), "tss://games/pixel-courier").unwrap();
        assert_eq!(t.as_str(), "https://twostepsstudio.gg/games/pixel-courier");
        let t = deep_link_target(&site(), "tss://").unwrap();
        assert_eq!(t.as_str(), "https://twostepsstudio.gg/");
    }

    #[test]
    fn links_never_leave_the_site() {
        for link in [
            "tss://evil.com@x/y",
            "tss://a/../b",
            "https://evil.com/",
            "tss:///\\evil.com",
            "not a url",
        ] {
            if let Some(t) = deep_link_target(&site(), link) {
                assert_eq!(t.origin(), site().origin(), "{link}");
            }
        }
        assert!(deep_link_target(&site(), "https://twostepsstudio.gg/x").is_none());
    }

    #[test]
    fn a_page_has_a_language_only_as_its_first_folder() {
        assert_eq!(page_language("/pl"), Some("pl"));
        assert_eq!(page_language("/en/games"), Some("en"));
        assert_eq!(page_language("en"), Some("en"));
        for other in ["/", "", "/plugins", "/games/pl", "/auth/callback"] {
            assert_eq!(page_language(other), None, "{other}");
        }
    }

    #[test]
    fn the_start_page_is_only_the_bundled_one() {
        for ok in [
            "tauri://localhost/index.html",
            "http://tauri.localhost/index.html",
        ] {
            assert!(is_start_page(&Url::parse(ok).unwrap()), "{ok}");
        }
        for bad in [
            "http://localhost/",
            "https://tauri.localhost.evil.com/",
            "tauri://evil/",
        ] {
            assert!(!is_start_page(&Url::parse(bad).unwrap()), "{bad}");
        }
    }

    #[test]
    fn only_the_site_stays_in_the_window() {
        assert!(is_site_page(
            &site(),
            &Url::parse("https://twostepsstudio.gg/pl/games").unwrap()
        ));
        assert!(!is_site_page(
            &site(),
            &Url::parse("https://discord.com/oauth2/authorize").unwrap()
        ));
        assert!(!is_site_page(
            &site(),
            &Url::parse("http://twostepsstudio.gg/").unwrap()
        ));
    }
}
