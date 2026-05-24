import { useState, useEffect } from "react";
import { Key, Check, AlertCircle } from "lucide-react";

type ProviderSetting = {
  name: string;
  key: string;
  placeholder: string;
  baseUrlKey?: string;
  baseUrlPlaceholder?: string;
};

const PROVIDERS: ProviderSetting[] = [
  {
    name: "OpenAI",
    key: "openai",
    placeholder: "sk-...",
  },
  {
    name: "Anthropic",
    key: "anthropic",
    placeholder: "sk-ant-...",
  },
  {
    name: "Google Gemini",
    key: "gemini",
    placeholder: "AI...",
  },
  {
    name: "OpenRouter",
    key: "openrouter",
    placeholder: "sk-or-...",
  },
  {
    name: "Ollama (local)",
    key: "ollama",
    placeholder: "(no key needed)",
    baseUrlKey: "ollama",
    baseUrlPlaceholder: "http://localhost:11434/v1",
  },
  {
    name: "LM Studio (local)",
    key: "lmstudio",
    placeholder: "(no key needed)",
    baseUrlKey: "lmstudio",
    baseUrlPlaceholder: "http://localhost:1234/v1",
  },
];

export function Settings() {
  const [providerKeys, setProviderKeys] = useState<Record<string, string>>({});
  const [providerUrls, setProviderUrls] = useState<Record<string, string>>({});
  const [defaultModel, setDefaultModel] = useState("gpt-4o-mini");
  const [defaultProvider, setDefaultProvider] = useState("openai");
  const [saved, setSaved] = useState<Record<string, boolean>>({});

  // Load existing settings
  useEffect(() => {
    const load = async () => {
      for (const p of PROVIDERS) {
        const key = await window.openbook.settings.get(`provider_${p.key}_api_key`);
        if (key) {
          setProviderKeys((prev) => ({ ...prev, [p.key]: key }));
        }
        if (p.baseUrlKey) {
          const url = await window.openbook.settings.get(`provider_${p.key}_base_url`);
          if (url) {
            setProviderUrls((prev) => ({ ...prev, [p.key]: url }));
          }
        }
      }
      const model = await window.openbook.settings.get("default_model");
      if (model) setDefaultModel(model);
      const provider = await window.openbook.settings.get("default_provider");
      if (provider) setDefaultProvider(provider);
    };
    load();
  }, []);

  const saveProvider = async (providerKey: string) => {
    const apiKey = providerKeys[providerKey] || "";
    const baseUrl = providerUrls[providerKey];

    await window.openbook.settings.setProvider(providerKey, apiKey, baseUrl);
    setSaved((prev) => ({ ...prev, [providerKey]: true }));
    setTimeout(() => setSaved((prev) => ({ ...prev, [providerKey]: false })), 2000);
  };

  const saveDefaults = async () => {
    await window.openbook.settings.set("default_provider", defaultProvider);
    await window.openbook.settings.set("default_model", defaultModel);
    setSaved((prev) => ({ ...prev, defaults: true }));
    setTimeout(() => setSaved((prev) => ({ ...prev, defaults: false })), 2000);
  };

  return (
    <div className="h-full overflow-y-auto p-6 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Settings</h1>

      {/* Default model */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-4">Default Model</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-sm text-gray-600 dark:text-gray-400 mb-1">
              Provider
            </label>
            <select
              value={defaultProvider}
              onChange={(e) => setDefaultProvider(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-sm bg-white dark:bg-gray-800 dark:border-gray-700"
            >
              {PROVIDERS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm text-gray-600 dark:text-gray-400 mb-1">
              Model
            </label>
            <input
              type="text"
              value={defaultModel}
              onChange={(e) => setDefaultModel(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-sm bg-white dark:bg-gray-800 dark:border-gray-700"
              placeholder="gpt-4o-mini"
            />
          </div>
          <button
            onClick={saveDefaults}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm"
          >
            {saved["defaults"] ? <Check size={16} /> : <Key size={16} />}
            {saved["defaults"] ? "Saved!" : "Save Defaults"}
          </button>
        </div>
      </section>

      {/* API Keys */}
      <section>
        <h2 className="text-lg font-semibold mb-4">API Keys</h2>
        <div className="space-y-6">
          {PROVIDERS.map((provider) => (
            <div key={provider.key} className="border rounded-xl p-4">
              <h3 className="font-medium text-sm mb-3">{provider.name}</h3>
              <div className="space-y-2">
                <input
                  type="password"
                  value={providerKeys[provider.key] || ""}
                  onChange={(e) =>
                    setProviderKeys((prev) => ({
                      ...prev,
                      [provider.key]: e.target.value,
                    }))
                  }
                  placeholder={provider.placeholder}
                  className="w-full rounded-lg border px-3 py-2 text-sm bg-white dark:bg-gray-800 dark:border-gray-700 font-mono"
                />
                {provider.baseUrlKey && (
                  <input
                    type="text"
                    value={providerUrls[provider.key] || ""}
                    onChange={(e) =>
                      setProviderUrls((prev) => ({
                        ...prev,
                        [provider.key]: e.target.value,
                      }))
                    }
                    placeholder={provider.baseUrlPlaceholder}
                    className="w-full rounded-lg border px-3 py-2 text-sm bg-white dark:bg-gray-800 dark:border-gray-700"
                  />
                )}
                <button
                  onClick={() => saveProvider(provider.key)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 text-sm transition-colors"
                >
                  {saved[provider.key] ? (
                    <>
                      <Check size={14} className="text-green-500" />
                      Saved!
                    </>
                  ) : (
                    "Save"
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Security notice */}
      <div className="mt-8 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
        <div className="flex gap-3">
          <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-800 dark:text-amber-200">
            <p className="font-medium">Local-first security</p>
            <p className="mt-1 text-xs opacity-80">
              API keys are stored locally in your SQLite database. They never
              leave your machine except when making API calls to the respective
              providers.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
