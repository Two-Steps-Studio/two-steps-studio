import { Download, FolderPlus, GitBranch, Heart, LayoutGrid, List, LogOut, Menu, MonitorDown, Moon, Pencil, RotateCcw, Search, Sun, Trash2, Upload as UploadIcon, UserRound, Warehouse, X } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import type { AssetCard, AssetPage, Collection, Session } from "../../shared/api.ts";
import { KIND_IDS, KINDS, type Kind } from "../../shared/catalog.ts";
import { ApiError, api, downloadUrl, isAbort, message } from "./api.ts";
import { readDrop, type Dropped } from "./analyze.ts";
import { CollectionHead } from "./CollectionHead.tsx";
import { App as AppScope, useApp, usePlayer, type AppContext, type Ask } from "./context.ts";
import { draggingOut, dragProblem, onDragError, prepareFiles } from "./desktop.ts";
import { Detail } from "./Detail.tsx";
import { NO_ORIGIN, OriginFields, TagsField, useSuggestions, type Origin } from "./Fields.tsx";
import { Filters } from "./Filters.tsx";
import { FolderCopy } from "./FolderCopy.tsx";
import { assets, size } from "./format.ts";
import { ASSET_DRAG, Card, isAudio, Row } from "./Items.tsx";
import { PlayerProvider } from "./Player.tsx";
import { listQuery, NO_FILTERS, useRoute, type Route } from "./route.ts";
import { Dialog, Empty, Field, IconButton, KIND_ICON } from "./ui.tsx";
import { ALL } from "./sync.ts";
import { Upload } from "./Upload.tsx";
import { lang, say, setLang, t } from "./lang.ts";

export function Root() {
  const [session, setSession] = useState<Session | "out" | { problem: string } | null>(null);
  const [version, setVersion] = useState(0);
  const [toasts, setToasts] = useState<{ id: number; text: string; bad: boolean }[]>([]);
  const [question, setQuestion] = useState<(Ask & { answer(yes: boolean): void }) | null>(null);
  const [collection, setCollection] = useState<{ id: string | null; add?: string[] } | null>(null);

  useEffect(() => {
    api<Session>("/api/session").then(setSession, (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) setSession("out");
      // A short break must not take the screen away.
      else setSession((old) => (old && old !== "out" && "me" in old ? old : { problem: message(error) }));
    });
  }, [version]);

  const changed = useCallback(() => setVersion((v) => v + 1), []);
  const toast = useCallback((text: string, bad = false) => {
    const id = Math.random();
    setToasts((all) => [...all.slice(-2), { id, text, bad }]);
    setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), bad ? 7000 : 3000);
  }, []);
  const ask = useCallback((q: Ask) => new Promise<boolean>((resolve) => {
    setQuestion({ ...q, answer: (yes) => { setQuestion(null); resolve(yes); } });
  }), []);
  const act = useCallback(async (work: () => Promise<unknown>, done?: string) => {
    try {
      await work();
      if (done) toast(done);
      return true;
    } catch (error) {
      toast(message(error), true);
      return false;
    } finally { changed(); }
  }, [changed, toast]);
  const editCollection = useCallback((id: string | null, add?: string[]) => setCollection({ id, add }), []);

  const ready = session && session !== "out" && "me" in session ? session : null;
  const value = useMemo<AppContext | null>(() => ready && { session: ready, version, changed, toast, ask, act, editCollection },
    [ready, version, changed, toast, ask, act, editCollection]);

  if (session === "out") return <SignIn />;
  if (!value) {
    return session && "problem" in session
      ? <main className="gate"><Empty art="empty" title={session.problem}><button type="button" className="button primary" onClick={changed}>{t("Spróbuj jeszcze raz", "Try again")}</button></Empty></main>
      : null;
  }
  return (
    <AppScope value={value}>
      <PlayerProvider>
        <Library />
        {collection && <CollectionForm id={collection.id} add={collection.add} onClose={() => setCollection(null)} />}
        {question && (
          <Dialog title={question.title} onClose={() => question.answer(false)}>
            {question.text && <p className="pad">{question.text}</p>}
            <div className="row end pad"><button type="button" className="button" onClick={() => question.answer(false)}>{t("Anuluj", "Cancel")}</button>
              <button type="button" className="button danger" onClick={() => question.answer(true)}>{question.action}</button></div>
          </Dialog>
        )}
      </PlayerProvider>
      <div className="toasts" role="status">{toasts.map((t) => <p key={t.id} className={t.bad ? "bad" : ""}>{t.text}</p>)}</div>
    </AppScope>
  );
}

function SignIn() {
  const params = new URLSearchParams(location.search);
  const problem = params.get("login");
  params.delete("login");
  const next = params.size ? `/?${params}` : "/";
  return (
    <main className="gate">
      <div className="sign-in">
        <img src="/icon-192.png" alt="Two Steps Studio" width={88} height={88} />
        <h1>{t("Magazyn", "Assets")}</h1>
        {problem === "denied" && <p className="bad">{t("Tego konta nie ma w żadnym zespole studia. Dopisuje administrator strony, w panelu Zespoły.", "This account is not in any of the studio's teams. A website administrator can add it in the Teams panel.")}</p>}
        {problem === "error" && <p className="bad">{t("Logowanie się nie udało. Spróbuj jeszcze raz.", "Signing in did not work. Try again.")}</p>}
        <a className="button primary" href={`/auth/login?next=${encodeURIComponent(next)}`}>{t("Zaloguj się przez Discorda", "Sign in with Discord")}</a>
        <LangSwitch />
      </div>
    </main>
  );
}

function LangSwitch() {
  return (
    <div className="langs" role="group" aria-label="Język / Language">
      {([["pl", "Polski"], ["en", "English"]] as const).map(([id, name]) => (
        <button key={id} type="button" lang={id} aria-pressed={lang === id} title={name} onClick={() => lang !== id && setLang(id)}>{id.toUpperCase()}</button>
      ))}
    </div>
  );
}

/** The library without a browser tab and without the internet. */
function ToComputer({ onClose }: { onClose(): void }) {
  const { session: { me, installer, used } } = useApp();
  return (
    <Dialog title={t("Magazyn na komputerze", "The library on your computer")} onClose={onClose}>
      <div className="report">
        <section className="form">
          <h3>{t("Cała biblioteka w folderze", "The whole library in a folder")}</h3>
          <FolderCopy source={{ id: ALL, name: t("Cała biblioteka", "The whole library") }}
            hint={t(`Kopia do pracy bez internetu, najwyżej ${size(used)}. Następnym razem pobierze tylko nowe i zmienione pliki.`, `A copy for working offline, ${size(used)} at most. Next time it downloads only new and changed files.`)} />
        </section>
        {(installer || me.staff) && (
          <section className="form">
            <h3>{t("Aplikacja na Windowsa", "Windows app")}</h3>
            {installer ? (
              <>
                <p className="muted">{t("Przeciągasz z niej pliki prosto do Unity, FL Studio albo Blendera.", "Drag files from it straight into Unity, FL Studio or Blender.")}</p>
                <div className="row end"><a className="button" href={downloadUrl(installer)} download={installer.name}><Download size={16} aria-hidden />{t("Pobierz", "Download")}, {size(installer.size)}</a></div>
              </>
            ) : <p className="muted">{t("Wrzuć do magazynu plik instalatora „TSS Assets ... setup.exe”, a zespół zobaczy tu przycisk do pobrania. Widzą to tylko administratorzy.", "Upload the installer “TSS Assets ... setup.exe” to the library and the team gets a download button here. Only administrators see this.")}</p>}
          </section>
        )}
      </div>
    </Dialog>
  );
}

function CollectionForm({ id, add, onClose }: { id: string | null; add?: string[]; onClose(): void }) {
  const { session, act } = useApp();
  const { change } = useRoute();
  const old = session.collections.find((c) => c.id === id);
  const [name, setName] = useState(old?.name ?? "");
  const [description, setDescription] = useState(old?.description ?? "");
  const save = async () => {
    const worked = await act(async () => {
      const saved = await api<{ id: string }>(id ? `/api/collections/${id}` : "/api/collections", { method: id ? "PUT" : "POST", body: { name, description } });
      if (add?.length) await api(`/api/collections/${saved.id}/items`, { body: { ids: add } });
      else if (!id) change({ ...NO_FILTERS, collection: saved.id });
    }, id ? t("Zapisane", "Saved") : t(`Nowa kolekcja: ${name}`, `New collection: ${name}`));
    if (worked) onClose();
  };
  return (
    <Dialog title={id ? t("Kolekcja", "Collection") : t("Nowa kolekcja", "New collection")} onClose={onClose}>
      <form className="form pad" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label={t("Nazwa", "Name")}><input required autoFocus maxLength={80} value={name} placeholder={t("Np. Life Flipper", "E.g. Life Flipper")} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t("Opis", "Description")}><textarea rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <div className="row end"><button type="submit" className="button primary">{t("Zapisz", "Save")}</button></div>
      </form>
    </Dialog>
  );
}

const VIEWS = [["favorite", t("Ulubione", "Favourites"), Heart], ["mine", t("Dodane przeze mnie", "Added by me"), UserRound], ["trash", t("Kosz", "Bin"), Trash2]] as const;

/** The studio's own Git server (tss-tools/repo/), reachable only in the NAS's network. */
const REPOS = "http://192.168.1.106:3030/";

function Sidebar({ kinds, open, onClose, onDropAssets }: { kinds: AssetPage["kinds"]; open: boolean; onClose(): void; onDropAssets(ids: string[], collection: Collection): void }) {
  const { session, editCollection } = useApp();
  const { route, change } = useRoute();
  const [target, setTarget] = useState("");
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme!);
  const [computer, setComputer] = useState(false);
  const to = (part: Route) => { change({ ...NO_FILTERS, ...part }); onClose(); };
  const plainView = !route.collection && !route.view;
  const link = (label: string, icon: ReactNode, active: boolean, part: Route, count?: number) => (
    <button type="button" className="nav" aria-current={active || undefined} onClick={() => to(part)}>{icon}<span>{label}</span>{!!count && <small>{count}</small>}</button>
  );
  const flip = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
    setTheme(next);
  };
  return (
    <>
      {open && <div className="shade" onClick={onClose} />}
      <nav className="sidebar" data-open={open} aria-label={t("Magazyn", "Assets")}>
        <div className="brand"><img src="/icon-192.png" alt="" width={34} height={34} /><b>{t("Magazyn", "Assets")}</b><IconButton label={t("Zamknij menu", "Close menu")} icon={X} className="only-small" onClick={onClose} /></div>
        <div className="nav-group">
          {link(t("Wszystko", "Everything"), <Warehouse size={18} aria-hidden />, plainView && !route.kind, {})}
          {KIND_IDS.map((k) => {
            const Icon = KIND_ICON[k];
            return <div key={k} data-kind={k}>{link(say(KINDS[k].label), <Icon size={18} aria-hidden />, plainView && route.kind === k, { kind: k }, plainView ? kinds[k] : undefined)}</div>;
          })}
        </div>
        <div className="nav-group">{VIEWS.map(([view, label, Icon]) => <div key={view}>{link(label, <Icon size={18} aria-hidden />, route.view === view, { view })}</div>)}</div>
        <div className="nav-group grow">
          <h2>{t("Kolekcje", "Collections")}<IconButton label={t("Nowa kolekcja", "New collection")} icon={FolderPlus} onClick={() => editCollection(null)} /></h2>
          {session.collections.map((c) => (
            <div key={c.id} className={target === c.id ? "drop-here" : ""}
              onDragOver={(e) => { if (e.dataTransfer.types.includes(ASSET_DRAG)) { e.preventDefault(); setTarget(c.id); } }} onDragLeave={() => setTarget("")}
              onDrop={(e) => { e.preventDefault(); setTarget(""); onDropAssets(JSON.parse(e.dataTransfer.getData(ASSET_DRAG) || "[]") as string[], c); }}>
              {link(c.name, <span className="dot" aria-hidden />, route.collection === c.id, { collection: c.id }, c.count)}
            </div>
          ))}
        </div>
        <footer className="sidebar-foot">
          <button type="button" className="button" onClick={() => setComputer(true)}><MonitorDown size={16} aria-hidden />{t("Na komputer", "To your computer")}</button>
          {session.me.staff && (
            <a className="nav" href={REPOS} target="_blank" rel="noreferrer" title={t("Otwiera się tylko w sieci domowej", "Opens only in the home network")}><GitBranch size={18} aria-hidden /><span>{t("Repo studia", "Studio repos")}</span><small>{t("w domu", "at home")}</small></a>
          )}
          {computer && <ToComputer onClose={() => setComputer(false)} />}
          <div className="disk" title={`${t("Wolne", "Free")}: ${size(session.free)}`}><progress max={session.used + session.free} value={session.used} aria-label={t("Zajęte miejsce", "Space used")} /><small>{size(session.used)} {t("zajęte", "used")}, {size(session.free)} {t("wolne", "free")}</small></div>
          <LangSwitch />
          <div className="me">
            {session.me.avatar ? <img src={session.me.avatar} alt="" width={28} height={28} /> : <UserRound size={20} aria-hidden />}
            <span>{session.me.name}</span>
            <IconButton label={theme === "dark" ? t("Jasny wygląd", "Light theme") : t("Ciemny wygląd", "Dark theme")} icon={theme === "dark" ? Sun : Moon} onClick={flip} />
            <IconButton label={t("Wyloguj", "Sign out")} icon={LogOut} onClick={() => void api("/auth/logout", { method: "POST" }).finally(() => location.assign("/"))} />
          </div>
        </footer>
      </nav>
    </>
  );
}

function useAssets(query: string) {
  const { version, toast } = useApp();
  const [state, setState] = useState<{ query: string; page: AssetPage } | null>(null);
  const [failed, setFailed] = useState("");
  const loading = useRef(false);
  const shown = useRef(0);
  shown.current = state?.query === query ? state.page.items.length : 0;

  useEffect(() => {
    const abort = new AbortController();
    const read = (offset: number) => api<AssetPage>(`/api/assets?${query}&offset=${offset}`, { signal: abort.signal });
    (async () => {
      const page = await read(0);
      // After a change the list keeps its length, so the place on the page stays.
      while (page.items.length < Math.min(shown.current, page.total)) {
        const more = await read(page.items.length);
        if (!more.items.length) break;
        page.items.push(...more.items);
      }
      setState({ query, page });
      setFailed("");
    })().catch((error: unknown) => { if (!isAbort(error)) setFailed(message(error)); });
    return () => abort.abort();
  }, [query, version]);

  const more = useCallback(async () => {
    if (loading.current || !state || state.query !== query || state.page.items.length >= state.page.total) return;
    loading.current = true;
    try {
      const next = await api<AssetPage>(`/api/assets?${query}&offset=${state.page.items.length}`);
      setState((old) => {
        if (old !== state) return old;
        const have = new Set(old.page.items.map((a) => a.id));
        return { query, page: { ...old.page, items: [...old.page.items, ...next.items.filter((a) => !have.has(a.id))] } };
      });
    } catch (error) { toast(message(error), true); } finally { loading.current = false; }
  }, [query, state, toast]);

  return { page: state?.page ?? null, fresh: state?.query === query, failed, more };
}

const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && (target as HTMLInputElement).type !== "checkbox");

function Library() {
  const { session, act, toast } = useApp();
  const { play, toggle, current } = usePlayer();
  const { route, change } = useRoute();
  const query = useDeferredValue(listQuery(route));
  const { page, fresh, failed, more } = useAssets(query);
  const [layout, setLayout] = useState(() => (localStorage.getItem("layout") === "list" ? "list" : "grid"));
  const [selected, setSelected] = useState<Map<string, AssetCard>>(new Map());
  const [upload, setUpload] = useState<Dropped[] | null>(null);
  const [over, setOver] = useState(false);
  const [menu, setMenu] = useState(false);
  const anchor = useRef("");
  const search = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const items = page?.items ?? [];
  const collection = session.collections.find((c) => c.id === route.collection);

  useEffect(() => onDragError((error) => toast(dragProblem(error), true)), [toast]);
  const scope = listQuery({ ...route, q: "", sort: "" });
  useEffect(() => setSelected(new Map()), [scope]);

  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) void more(); }, { rootMargin: "800px" });
    watch.observe(end.current!);
    return () => watch.disconnect();
  }, [more]);

  const open = (asset: AssetCard, replace = false) => change({ id: asset.id }, replace);
  const select = (asset: AssetCard, range: boolean) => {
    const next = new Map(selected);
    const from = items.findIndex((a) => a.id === anchor.current);
    const to = items.findIndex((a) => a.id === asset.id);
    if (range && from >= 0) for (const a of items.slice(Math.min(from, to), Math.max(from, to) + 1)) next.set(a.id, a);
    else if (!next.delete(asset.id)) next.set(asset.id, asset);
    anchor.current = asset.id;
    setSelected(next);
    if (next.size) prepareFiles([...next.values()].slice(0, 20));
  };

  // One listener for the whole app, always with the current state.
  const onKey = useRef((_: KeyboardEvent) => {});
  onKey.current = (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") {
      if (typing(e.target)) return (e.target as HTMLElement).blur();
      if (selected.size) return setSelected(new Map());
      if (route.id) change({ id: "" });
      return;
    }
    if (typing(e.target)) return;
    if (e.key === "/") { e.preventDefault(); return search.current?.focus(); }
    if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
      const asset = items.find((a) => a.id === route.id);
      if (asset && isAudio(asset)) { e.preventDefault(); toggle(asset); } else if (current) { e.preventDefault(); toggle(); }
      return;
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    // In the 3D view the arrows belong to the model.
    if (!step || !items.length || (e.target instanceof HTMLCanvasElement)) return;
    e.preventDefault();
    const at = items.findIndex((a) => a.id === route.id);
    const next = items[at < 0 ? 0 : Math.max(0, Math.min(items.length - 1, at + step))];
    open(next, true);
    if (isAudio(next)) play(next);
    document.querySelector(`[data-id="${next.id}"]`)?.scrollIntoView({ block: "nearest" });
    if (at >= items.length - 6) void more();
  };
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  const filesOver = (e: DragEvent) => e.dataTransfer.types.includes("Files") && !e.dataTransfer.types.includes(ASSET_DRAG) && !draggingOut;
  const onDrop = async (e: DragEvent) => {
    if (!filesOver(e)) return;
    e.preventDefault();
    setOver(false);
    const files = await readDrop(e.dataTransfer);
    if (files.length) setUpload(files);
  };
  const collect = (ids: string[], c: Collection) => ids.length && act(() => api(`/api/collections/${c.id}/items`, { body: { ids } }), t(`W kolekcji ${c.name}: ${assets(ids.length)}`, `In ${c.name}: ${assets(ids.length)}`));

  const Item = layout === "list" ? Row : Card;
  const filtered = !!(route.q || route.usage || route.team || route.tag || route.author || route.bpm || route.length || route.color || route.kind);
  const title = collection?.name ?? VIEWS.find(([v]) => v === route.view)?.[1] ?? (route.kind ? say(KINDS[route.kind as Kind].label) : t("Wszystko", "Everything"));

  return (
    <div className="app" data-detail={!!route.id} data-player={!!current}
      onDragOver={(e) => { if (filesOver(e)) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }} onDrop={(e) => void onDrop(e)}>
      <Sidebar kinds={page?.kinds ?? {}} open={menu} onClose={() => setMenu(false)} onDropAssets={(ids, c) => void collect(ids, c)} />
      <main className="main">
        <header className="toolbar">
          <IconButton label={t("Menu", "Menu")} icon={Menu} className="only-small" onClick={() => setMenu(true)} />
          <label className="search"><Search size={18} aria-hidden />
            <input ref={search} type="search" value={route.q ?? ""} placeholder={t("Szukaj", "Search")} aria-label={t("Szukaj", "Search")} enterKeyHint="search" onChange={(e) => change({ q: e.target.value }, true)} />
            <kbd>/</kbd>
          </label>
          <button type="button" className="button primary" onClick={() => setUpload([])}><UploadIcon size={16} aria-hidden /><span>{t("Wrzuć", "Upload")}</span></button>
        </header>
        <div className="content">
          {collection ? <CollectionHead collection={collection} /> : <h1>{title}</h1>}
          <Filters>
            <span className="muted count">{page && assets(page.total)}</span>
            <div className="switch">
              <IconButton label={t("Kafelki", "Tiles")} icon={LayoutGrid} active={layout === "grid"} onClick={() => { setLayout("grid"); localStorage.setItem("layout", "grid"); }} />
              <IconButton label={t("Lista", "List")} icon={List} active={layout === "list"} onClick={() => { setLayout("list"); localStorage.setItem("layout", "list"); }} />
            </div>
          </Filters>
          {!!page?.tags.length && !route.tag && (
            <div className="tag-bar">{page.tags.slice(0, 16).map(({ tag }) => <button type="button" className="chip" key={tag} onClick={() => change({ tag })}>{tag}</button>)}</div>
          )}
          {failed ? <Empty art="empty" title={failed} /> : page && fresh && items.length === 0 ? (
            filtered ? <Empty art="no-results" title={t("Nic takiego tu nie ma", "Nothing like that here")}><button type="button" className="button" onClick={() => change({ ...NO_FILTERS, collection: route.collection, view: route.view, ...(route.collection || route.view ? {} : { kind: route.kind }) })}>{t("Wyczyść filtry", "Clear filters")}</button></Empty>
              : route.view === "trash" ? <Empty art="empty" title={t("Kosz jest pusty", "The bin is empty")} />
                : route.view === "favorite" ? <Empty art="empty" title={t("Jeszcze nic nie lubisz", "No favourites yet")} />
                  : <Empty art="empty" title={t("Pusto", "Nothing here")}>{!route.view && <button type="button" className="button primary" onClick={() => setUpload([])}>{t("Wrzuć pierwsze pliki", "Upload the first files")}</button>}</Empty>
          ) : (
            <div className={layout} data-stale={!fresh}>
              {items.map((a) => (
                <Item key={a.id} asset={a} open={a.id === route.id} selected={selected.has(a.id)} selecting={selected.size > 0}
                  dragged={(d) => (selected.has(d.id) ? [...selected.values()] : [d])} onOpen={open} onSelect={select} />
              ))}
            </div>
          )}
          <div ref={end} />
        </div>
        {selected.size > 0 && <BulkBar selected={[...selected.values()]} trash={route.view === "trash"} collection={collection} onDone={() => setSelected(new Map())} />}
      </main>
      {route.id && <Detail id={route.id} onClose={() => change({ id: "" })} />}
      {over && <div className="drop-screen"><p><UploadIcon size={28} aria-hidden />{t("Upuść, żeby wrzucić do magazynu", "Drop to upload")}</p></div>}
      {upload && <Upload initial={upload} collection={collection?.id} onClose={() => setUpload(null)} />}
    </div>
  );
}

function BulkBar({ selected, trash, collection, onDone }: { selected: AssetCard[]; trash: boolean; collection?: Collection; onDone(): void }) {
  const { session, act, ask, editCollection } = useApp();
  const [editing, setEditing] = useState(false);
  const ids = selected.map((a) => a.id);
  const collect = (id: string, inside: boolean, done: string) => act(() => api(`/api/collections/${id}/items`, { body: { ids, inside } }), done);
  const bin = async (deleted: boolean) => {
    if (deleted && !(await ask({ title: t(`Usunąć: ${assets(ids.length)}?`, `Delete ${assets(ids.length)}?`), text: t("Przez 30 dni można przywrócić z kosza.", "You can restore them from the bin for 30 days."), action: t("Usuń", "Delete") }))) return;
    if (await act(() => api("/api/edit", { body: { ids, deleted } }), deleted ? t("W koszu", "In the bin") : t("Przywrócone", "Restored"))) onDone();
  };
  return (
    <div className="bulk" role="toolbar" aria-label={t("Zaznaczone", "Selected")}>
      <b>{assets(ids.length)}</b>
      {trash ? <button type="button" className="button" onClick={() => void bin(false)}><RotateCcw size={16} aria-hidden />{t("Przywróć", "Restore")}</button> : (
        <>
          <a className="button" href={`/api/zip?lang=${lang}&ids=${ids.join(",")}`} download>ZIP</a>
          <select value="" aria-label={t("Dodaj do kolekcji", "Add to a collection")} onChange={(e) => {
            const c = session.collections.find((x) => x.id === e.target.value);
            if (c) void collect(c.id, true, t(`W kolekcji ${c.name}: ${assets(ids.length)}`, `In ${c.name}: ${assets(ids.length)}`)); else editCollection(null, ids);
          }}>
            <option value="" disabled>{t("Do kolekcji", "Add to collection")}</option>
            {session.collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="new">{t("Nowa kolekcja", "New collection")}</option>
          </select>
          {collection && <button type="button" className="button" onClick={async () => { if (await collect(collection.id, false, t("Wyjęte z kolekcji", "Taken out of the collection"))) onDone(); }}>{t("Wyjmij", "Take out")}</button>}
          <button type="button" className="button" onClick={() => setEditing(true)}><Pencil size={16} aria-hidden />{t("Edytuj", "Edit")}</button>
          <IconButton label={t("Do kosza", "Move to bin")} icon={Trash2} onClick={() => void bin(true)} />
        </>
      )}
      <IconButton label={t("Odznacz", "Clear selection")} icon={X} onClick={onDone} />
      {editing && <BulkEdit ids={ids} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** Changes only what was filled in. */
function BulkEdit({ ids, onClose }: { ids: string[]; onClose(): void }) {
  const { act } = useApp();
  const suggestions = useSuggestions();
  const [tags, setTags] = useState<string[]>([]);
  const [withOrigin, setWithOrigin] = useState(false);
  const [origin, setOrigin] = useState<Origin>(NO_ORIGIN);
  const save = async () => {
    if (await act(() => api("/api/edit", { body: { ids, addTags: tags, ...(withOrigin ? origin : {}) } }), t(`Zmienione: ${assets(ids.length)}`, `Changed: ${assets(ids.length)}`))) onClose();
  };
  return (
    <Dialog title={t(`Edytuj: ${assets(ids.length)}`, `Edit ${assets(ids.length)}`)} onClose={onClose}>
      <form className="form pad" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <TagsField label={t("Dodaj tagi", "Add tags")} value={tags} onChange={setTags} tags={suggestions.tags} />
        <label className="check"><input type="checkbox" checked={withOrigin} onChange={(e) => setWithOrigin(e.target.checked)} /><span>{t("Zmień licencję, autora i dział we wszystkich", "Change licence, author and team in all of them")}</span></label>
        {withOrigin && <OriginFields value={origin} onChange={setOrigin} authors={suggestions.authors} />}
        <div className="row end"><button type="submit" className="button primary" disabled={!tags.length && !withOrigin}>{t("Zapisz", "Save")}</button></div>
      </form>
    </Dialog>
  );
}
