"use client";

import { useEffect, useMemo, useState } from "react";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { Select } from "@base-ui/react/select";
import { Switch } from "@base-ui/react/switch";
import { getJson, sendJson } from "@/components/api";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ChevronIcon } from "@/components/ui/icons";
import styles from "./Settings.module.css";

interface ProviderMeta {
  id: string;
  label: string;
  needsKey: boolean;
  editableBaseURL: boolean;
  defaultModel: string;
  keyDetected: boolean;
  baseURL: string;
}

interface SearchProviderMeta {
  id: string;
  label: string;
  keyDetected: boolean;
}

interface Prefs {
  activeProvider: string;
  models: Record<string, string>;
  baseURLs: Record<string, string>;
  search: { enabled: boolean; provider: string };
}

/**
 * Settings: the active AI provider and model (and base URL for local runtimes), and web search.
 * API keys are NOT entered here — they come from env vars / config file; we only show whether a
 * key was detected.
 */
export function SettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Settings" className={styles.popup}>
      <Settings />
    </Modal>
  );
}

function Settings() {
  const [providers, setProviders] = useState<ProviderMeta[]>([]);
  const [searchProviders, setSearchProviders] = useState<SearchProviderMeta[]>([]);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getJson<{ prefs: Prefs; providers: ProviderMeta[]; searchProviders: SearchProviderMeta[] }>(
      "/api/settings",
    )
      .then((d) => {
        setPrefs(d.prefs);
        setProviders(d.providers);
        setSearchProviders(d.searchProviders ?? []);
      })
      .catch(() => {});
  }, []);

  // Auto-fetch available models when the active provider changes.
  useEffect(() => {
    const provider = prefs?.activeProvider;
    if (!provider) return;
    let cancelled = false;
    getJson<{ models: string[] }>(`/api/models?provider=${provider}`)
      .then((d) => !cancelled && setModels(d.models ?? []))
      .catch(() => !cancelled && setModels([]));
    return () => {
      cancelled = true;
    };
  }, [prefs?.activeProvider]);

  const active = providers.find((p) => p.id === prefs?.activeProvider);
  const activeSearch = searchProviders.find((s) => s.id === prefs?.search.provider);

  // Map id -> label so the Select trigger shows the provider name.
  const providerItems = useMemo(
    () => Object.fromEntries(providers.map((p) => [p.id, p.label] as const)),
    [providers],
  );
  const searchProviderItems = useMemo(
    () => Object.fromEntries(searchProviders.map((s) => [s.id, s.label] as const)),
    [searchProviders],
  );

  function update(patch: Partial<Prefs>) {
    setPrefs((prev) => (prev ? { ...prev, ...patch } : prev));
    setSaved(false);
  }

  async function save() {
    if (!prefs) return;
    const res = await sendJson("/api/settings", "PUT", prefs).catch(() => null);
    if (res?.ok) setSaved(true);
  }

  return (
    <div className={styles.content}>
      {!prefs ? (
        <p className={styles.hint}>Loading…</p>
      ) : (
        <>
          <h3 className={styles.section}>AI provider</h3>
          <label className={styles.field}>
            <span className={styles.label}>Provider</span>
            <Select.Root
              items={providerItems}
              value={prefs.activeProvider}
              onValueChange={(v) => update({ activeProvider: v as string })}
            >
              <Select.Trigger className={styles.select}>
                <Select.Value />
                <Select.Icon className={styles.selectIcon}>
                  <ChevronIcon size={14} />
                </Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner
                  className={styles.selectPositioner}
                  side="bottom"
                  align="start"
                  sideOffset={6}
                  alignItemWithTrigger={false}
                >
                  <Select.Popup className={styles.selectPopup}>
                    {providers.map((p) => (
                      <Select.Item key={p.id} value={p.id} className={styles.selectItem}>
                        <Select.ItemText>{p.label}</Select.ItemText>
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </label>

          {active && (
            <p className={styles.keyStatus}>
              {active.keyDetected ? (
                <span className={styles.ok}>● key detected</span>
              ) : (
                <span className={styles.warn}>● no key — set it in app/.env.local</span>
              )}
            </p>
          )}

          <ModelField
            models={models}
            value={prefs.models[prefs.activeProvider] ?? ""}
            placeholder={active?.defaultModel || "model id"}
            onChange={(model) =>
              update({ models: { ...prefs.models, [prefs.activeProvider]: model } })
            }
          />

          {active?.editableBaseURL && (
            <label className={styles.field}>
              <span className={styles.label}>Base URL</span>
              <input
                className={styles.control}
                value={prefs.baseURLs[prefs.activeProvider] ?? ""}
                placeholder={active.baseURL}
                onChange={(e) =>
                  update({
                    baseURLs: { ...prefs.baseURLs, [prefs.activeProvider]: e.target.value },
                  })
                }
              />
            </label>
          )}

          <div className={styles.toggleRow}>
            <h3 className={styles.section}>Web search</h3>
            <Switch.Root
              className={styles.switch}
              checked={prefs.search.enabled}
              aria-label="Web search"
              onCheckedChange={(enabled) =>
                update({ search: { ...prefs.search, enabled } })
              }
            >
              <Switch.Thumb className={styles.thumb} />
            </Switch.Root>
          </div>

          {prefs.search.enabled && (
            <>
              <label className={styles.field}>
                <span className={styles.label}>Search provider</span>
                <Select.Root
                  items={searchProviderItems}
                  value={prefs.search.provider}
                  onValueChange={(v) =>
                    update({ search: { ...prefs.search, provider: v as string } })
                  }
                >
                  <Select.Trigger className={styles.select}>
                    <Select.Value />
                    <Select.Icon className={styles.selectIcon}>
                      <ChevronIcon size={14} />
                    </Select.Icon>
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner
                      className={styles.selectPositioner}
                      side="bottom"
                      align="start"
                      sideOffset={6}
                      alignItemWithTrigger={false}
                    >
                      <Select.Popup className={styles.selectPopup}>
                        {searchProviders.map((s) => (
                          <Select.Item key={s.id} value={s.id} className={styles.selectItem}>
                            <Select.ItemText>{s.label}</Select.ItemText>
                          </Select.Item>
                        ))}
                      </Select.Popup>
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
              </label>

              {activeSearch && (
                <p className={styles.keyStatus}>
                  {activeSearch.keyDetected ? (
                    <span className={styles.ok}>● key detected</span>
                  ) : (
                    <span className={styles.warn}>● no key — set it in app/.env.local</span>
                  )}
                </p>
              )}
            </>
          )}

          <Button variant="accent" size="sm" className={styles.save} onClick={save}>
            {saved ? "Saved" : "Save"}
          </Button>
        </>
      )}
    </div>
  );
}

/**
 * The model id: free text, with the provider's models suggested as you type (or all of them
 * from the chevron). The one in use is checked; anything typed is kept as-is.
 */
function ModelField({
  models,
  value,
  placeholder,
  onChange,
}: {
  models: string[];
  value: string;
  placeholder: string;
  onChange: (model: string) => void;
}) {
  // What you've typed since the list opened; null shows every model (e.g. when the field
  // already holds a full id, opening the list shouldn't narrow it to that one).
  const [query, setQuery] = useState<string | null>(null);
  const shown = useMemo(() => {
    const q = query?.trim().toLowerCase();
    return q ? models.filter((m) => m.toLowerCase().includes(q)) : models;
  }, [models, query]);

  return (
    <div className={styles.field}>
      <span className={styles.label}>Model</span>
      <Autocomplete.Root
        items={models}
        filteredItems={shown}
        value={value}
        onValueChange={(model, details) => {
          onChange(model);
          setQuery(details.reason === "input-change" ? model : null);
        }}
        // Opening by click or chevron shows everything; opening by typing keeps the query.
        onOpenChange={(open, details) => {
          if (open && details.reason !== "input-change") setQuery(null);
        }}
        openOnInputClick
      >
        <div className={styles.combo}>
          <Autocomplete.Input
            className={`${styles.control} ${styles.comboInput}`}
            placeholder={placeholder}
            aria-label="Model"
          />
          <Autocomplete.Trigger className={styles.comboTrigger} aria-label="Show models">
            <ChevronIcon size={14} />
          </Autocomplete.Trigger>
        </div>
        <Autocomplete.Portal>
          <Autocomplete.Positioner
            className={styles.selectPositioner}
            side="bottom"
            align="start"
            sideOffset={6}
          >
            <Autocomplete.Popup className={`${styles.selectPopup} ${styles.modelPopup}`}>
              <Autocomplete.Empty className={styles.modelEmpty}>
                {models.length === 0
                  ? "No model list for this provider. Type a model id."
                  : "No matching models. The id you typed will be used."}
              </Autocomplete.Empty>
              <Autocomplete.List className={styles.modelList}>
                {(model: string) => (
                  <Autocomplete.Item
                    key={model}
                    value={model}
                    className={`${styles.selectItem} ${styles.modelItem}`}
                    data-current={model === value || undefined}
                  >
                    <span className={styles.modelName}>{model}</span>
                    {model === value && <CheckIcon />}
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>
    </div>
  );
}

function CheckIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12l5 5l10 -10" />
    </svg>
  );
}
