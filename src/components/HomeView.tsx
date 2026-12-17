import { useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { ChevronDownRegular } from "@fluentui/react-icons";
import {
  WinDriveIcon,
  WinNetworkDriveIcon,
  DriveMeter,
  EntryIcon,
} from "./FileIcon";
import { HOME_RECENT_FOLDERS, useAppData } from "../stores/appdata";
import { useSystemInfo } from "../hooks/useSystemInfo";
import { formatSize } from "../util/format";
import { useDateFormat, useSettings } from "../stores/settings";
import { useUI, type MenuItemSpec } from "../stores/ui";
import {
  copyAsPath,
  setViewEntries,
  navigateTo,
  activateEntry,
  openFile as openFileAt,
  spacePreview,
  shareItems,
  revealInFinder,
} from "../actions";
import { formatDate, basename } from "../util/format";
import { usePaneStore, useTabs } from "../stores/tabs";
import { useRovingFocus } from "../hooks/useRovingFocus";
import type { FileEntry, RecentItem } from "../types";
import { FILE_MANAGER, ON_LINUX } from "../util/platform";

function toPseudoEntry(path: string, modifiedMs: number, isDir = false): FileEntry {
  const name = basename(path);
  const ext = name.includes(".")
    ? name.split(".").pop()!.toLowerCase()
    : "";
  return {
    name,
    path,
    isDir,
    isHidden: false,
    isSymlink: false,
    isPackage: false,
    size: 0,
    modifiedMs,
    createdMs: 0,
    ext,
  };
}

function tileProps(path: string, onSelect: (path: string) => void) {
  const open = () => navigateTo({ kind: "path", path });
  return {
    onClick: () => onSelect(path),
    onDoubleClick: open,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        open();
      }
    },
  };
}

function openFile(entry: FileEntry) {
  if (entry.isDir) {
    navigateTo({ kind: "path", path: entry.path });
    return;
  }
  openFileAt(entry.path);
}

/** A file opens in the preview bar while the bar is open. */
function activate(entry: FileEntry) {
  if (entry.isDir) openFile(entry);
  else activateEntry(entry);
}

function homeMenu(entry: FileEntry, kind: "fav" | "recent", x: number, y: number): MenuItemSpec[] {
  const appdata = useAppData.getState();
  const ui = useUI.getState();
  return [
    { key: "open", label: "Open", onSelect: () => openFile(entry) },
    {
      key: "reveal",
      label: "Open file location",
      onSelect: () => useTabs.getState().reveal(entry.path),
    },
    { key: "finder", label: `Reveal in ${FILE_MANAGER}`, onSelect: () => revealInFinder([entry.path]) },
    {
      key: "remove",
      label: kind === "fav" ? "Remove from Favorites" : "Remove from Recent",
      onSelect: () => {
        if (kind === "fav") {
          appdata.toggleFavorite({
            path: entry.path,
            name: entry.name,
            dirName: "",
            modifiedMs: entry.modifiedMs,
          });
        } else {
          appdata.removeRecent(entry.path);
        }
      },
    },
    { key: "d", dividerBefore: true },
    ...(ON_LINUX ? [] : [{ key: "share", label: "Share", onSelect: () => shareItems([entry.path], { x, y, width: 1, height: 1 }) }]),
    { key: "copy-path", label: "Copy as path", onSelect: () => copyAsPath([entry.path]) },
    { key: "props", label: "Properties", onSelect: () => ui.openProperties(entry) },
  ];
}

function InfoRow(props: {
  kind: "fav" | "recent";
  entry: FileEntry;
  dateMs: number;
  location: string;
  selected: boolean;
  onSelect: (path: string) => void;
  onContextMenu: (e: React.MouseEvent, entry: FileEntry) => void;
}) {
  const { kind, entry, dateMs, location, selected, onSelect, onContextMenu } = props;
  useDateFormat();
  return (
    <div
      className={`filerow${selected ? " selected" : ""}`}
      data-prefetch={entry.isDir && !entry.isPackage ? entry.path : undefined}
      role="option"
      aria-selected={selected}
      tabIndex={-1}
      onClick={() => onSelect(entry.path)}
      onDoubleClick={() => activate(entry)}
      onContextMenu={(e) => onContextMenu(e, entry)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter") {
          e.preventDefault();
          activate(entry);
        } else if (e.key === " ") {
          e.preventDefault();
          onSelect(entry.path);
          // Select, then preview, as the folder listing does. The Linux viewers show files only.
          if (!e.repeat && !(ON_LINUX && entry.isDir)) spacePreview([entry.path]);
        } else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
          e.preventDefault();
          const r = e.currentTarget.getBoundingClientRect();
          useUI.getState().openContextMenu(r.left + 32, r.bottom, homeMenu(entry, kind, r.left + 32, r.bottom));
        }
      }}
    >
      <span className="ficon">
        <EntryIcon entry={entry} size={24} />
      </span>
      <span className="fname">{entry.name}</span>
      <span className="fdate">{formatDate(dateMs)}</span>
      <span className="floc">{location}</span>
    </div>
  );
}

// One Tab stop per list. Up, Down, Home and End move between rows.
export function RovingListbox(props: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const roving = useRovingFocus(ref, { selector: '[role="option"]', vertical: true });
  return (
    <div
      ref={ref}
      className="filelist"
      role="listbox"
      aria-label={props.label}
      onFocus={roving.onFocus}
      onKeyDown={roving.onKeyDown}
    >
      {props.children}
    </div>
  );
}

export function Section(props: {
  label: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  /** Shown in place of `label`. `label` still keys the collapsed state. */
  heading?: React.ReactNode;
  /** Keeps collapsed states apart between pages. */
  scope?: string;
}) {
  const key = `${props.scope ?? "home"}:${props.label}`;
  const open = !useSettings((s) => s.collapsedSections).includes(key);
  const setOpen = () => useSettings.getState().toggleSection(key);
  return (
    <div className="section">
      <div className="section-h">
        <h2 className="section-title">
          <button
            className="section-toggle"
            aria-expanded={open}
            onClick={setOpen}
          >
            <span className={`navchev${open ? " open" : ""}`} aria-hidden>
              <ChevronDownRegular />
            </span>
            {props.heading ?? props.label}
          </button>
        </h2>
        <span className="section-action">{props.action}</span>
      </div>
      {open && props.children}
    </div>
  );
}

const HIDDEN_VOLUME_NAMES = new Set(["Recovery", "Preboot", "VM", "Update"]);

export function HomeView() {
  const appdata = useAppData(
    useShallow((s) => ({
      favorites: s.favorites,
      recentFolders: s.recentFolders,
      recents: s.recents,
      clearFavorites: s.clearFavorites,
      clearRecentFolders: s.clearRecentFolders,
      clearRecents: s.clearRecents,
    }))
  );
  const ui = useUI.getState();
  const [selected, setSelected] = useState<string | null>(null);
  const volumes = (useSystemInfo()?.volumes ?? []).filter(
    (v) => !HIDDEN_VOLUME_NAMES.has(v.name)
  );

  const paneTabs = usePaneStore();
  useEffect(() => {
    const s = paneTabs.getState();
    setViewEntries(s.pane, []);
    s.setListingCount(0);
    s.setSelectionBytes(0);
  }, [paneTabs]);

  const listContextMenu = (
    e: React.MouseEvent,
    entry: FileEntry,
    kind: "fav" | "recent"
  ) => {
    e.preventDefault();
    ui.openContextMenu(e.clientX, e.clientY, homeMenu(entry, kind, e.clientX, e.clientY));
  };

  return (
    <div className="content home">
      {volumes.length > 0 && (
        <Section label="Drives">
          <div className="qa-grid">
            {volumes.map((vol) => {
              const used = vol.totalBytes - vol.freeBytes;
              return (
                <div
                  key={vol.path}
                  className={`qa-tile drive${selected === vol.path ? " selected" : ""}`}
                  title={vol.path}
                  data-prefetch={vol.path}
                >
                  <button
                    className="qa-main"
                    aria-pressed={selected === vol.path}
                    {...tileProps(vol.path, setSelected)}
                  >
                    <span className="qa-icon" aria-hidden>
                      {vol.isNetwork ? <WinNetworkDriveIcon size={44} /> : <WinDriveIcon size={44} />}
                    </span>
                    <span className="qa-text">
                      <span className="qa-name">{vol.name}</span>
                      {vol.totalBytes > 0 && (
                        <>
                          <DriveMeter usedBytes={used} totalBytes={vol.totalBytes} />
                          <span className="qa-sub">
                            {formatSize(vol.freeBytes)} free of {formatSize(vol.totalBytes)}
                          </span>
                        </>
                      )}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      <Section
        label="Favorites"
        action={
          appdata.favorites.length > 0 ? (
            <button
              className="link-btn"
              onClick={() =>
                ui.openConfirm({
                  title: "Clear all favorites?",
                  message: `This removes all ${appdata.favorites.length} favorites from the list. The files themselves are not touched.`,
                  confirmLabel: "Clear all",
                  danger: true,
                  onConfirm: () => appdata.clearFavorites(),
                })
              }
            >
              Clear all
            </button>
          ) : null
        }
      >
        <RovingListbox label="Favorites">
          {appdata.favorites.length === 0 ? (
            <div className="list-empty">
              Add items with right-click → "Add to Favorites".
            </div>
          ) : (
            appdata.favorites.map((f) => {
              const entry = toPseudoEntry(f.path, f.modifiedMs, f.isDir === true);
              return (
                <InfoRow
                  kind="fav"
                  key={f.path}
                  entry={entry}
                  dateMs={f.modifiedMs}
                  location={f.dirName}
                  selected={selected === f.path}
                  onSelect={setSelected}
                  onContextMenu={(e, entry) => listContextMenu(e, entry, "fav")}
                />
              );
            })
          )}
        </RovingListbox>
      </Section>

      <Section
        label="Recent folders"
        action={
          appdata.recentFolders.length > 0 ? (
            <button
              className="link-btn"
              onClick={() =>
                ui.openConfirm({
                  title: "Clear recent folders?",
                  message: "This empties the list and resets which folders the command palette ranks first. The folders themselves are not touched.",
                  confirmLabel: "Clear all",
                  danger: true,
                  onConfirm: () => appdata.clearRecentFolders(),
                })
              }
            >
              Clear all
            </button>
          ) : null
        }
      >
        <RovingListbox label="Recent folders">
          {appdata.recentFolders.length === 0 ? (
            <div className="list-empty">Folders you open will show up here.</div>
          ) : (
            appdata.recentFolders.slice(0, HOME_RECENT_FOLDERS).map((r: RecentItem) => (
              <InfoRow
                kind="recent"
                key={r.path}
                entry={toPseudoEntry(r.path, r.ts, true)}
                dateMs={r.ts}
                location={r.dirName}
                selected={selected === r.path}
                onSelect={setSelected}
                onContextMenu={(e, entry) => listContextMenu(e, entry, "recent")}
              />
            ))
          )}
        </RovingListbox>
      </Section>

      <Section
        label="Recent"
        heading="Recent files"
        action={
          appdata.recents.length > 0 ? (
            <button
              className="link-btn"
              onClick={() =>
                ui.openConfirm({
                  title: "Clear recent files?",
                  message: "This empties the list. The files themselves are not touched.",
                  confirmLabel: "Clear all",
                  danger: true,
                  onConfirm: () => appdata.clearRecents(),
                })
              }
            >
              Clear all
            </button>
          ) : null
        }
      >
        <RovingListbox label="Recent files">
          {appdata.recents.length === 0 ? (
            <div className="list-empty">Files you open will show up here.</div>
          ) : (
            appdata.recents.map((r: RecentItem) => {
              const entry = toPseudoEntry(r.path, r.ts);
              return (
                <InfoRow
                  kind="recent"
                  key={r.path}
                  entry={entry}
                  dateMs={r.ts}
                  location={r.dirName}
                  selected={selected === r.path}
                  onSelect={setSelected}
                  onContextMenu={(e, entry) =>
                    listContextMenu(e, entry, "recent")
                  }
                />
              );
            })
          )}
        </RovingListbox>
      </Section>
    </div>
  );
}
