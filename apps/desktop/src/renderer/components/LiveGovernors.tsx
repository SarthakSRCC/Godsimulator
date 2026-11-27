import { useEffect, useState } from "react";
import { groqModels, providers, type Provider } from "../../shared/council";
export function LiveGovernors() {
  const api = window.omniHost?.council;
  const [provider, setProvider] = useState<Provider>("ChatGPT"),
    [key, setKey] = useState(""),
    [model, setModel] = useState(""),
    [notice, setNotice] = useState("");
  useEffect(() => {
    let current = true;
    setKey("");
    setModel("");
    setNotice("");
    api
      ?.status()
      .then((all) => {
        if (current) {
          setModel(all[provider].model);
          setNotice(
            all[provider].ready
              ? "Credentials configured for this session."
              : "Enter your API model ID and key, or configure them in the launch environment.",
          );
        }
      })
      .catch(() => {
        if (current) setNotice("Could not read provider configuration.");
      });
    return () => {
      current = false;
    };
  }, [api, provider]);
  return (
    <details className="experiment-editor">
      <summary>Live governors</summary>
      <p>
        Choose the provider as a realm’s governor in the experiment library.
        Each live realm requests one paid API decision at founding and every
        eight seasons during play. Keys entered here last until the app closes.
      </p>
      {api ? (
        <form
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            if (!e.currentTarget.reportValidity()) return;
            try {
              await api.configure(provider, model.trim(), key);
              setKey("");
              const all = await api.status();
              setNotice(
                all[provider].ready
                  ? "Provider configured. Start a realm with this governor to request its first decision."
                  : "Model saved. An API key is still required.",
              );
            } catch (err) {
              setNotice(String(err));
            }
          }}
        >
          <label>
            Provider
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as Provider)}
            >
              {providers.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            API model ID
            <input
              list={provider === "Groq" ? "groq-governor-models" : undefined}
              required
              value={model}
              onChange={(e) => setModel(e.target.value)}
              maxLength={120}
            />
          </label>
          {provider === "Groq" && <datalist id="groq-governor-models">{groqModels.map(id => <option key={id} value={id}/>)}</datalist>}
          <label>
            Session API key
            <input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </label>
          <button className="button" type="submit">
            Configure provider
          </button>
          <span role="status">{notice}</span>
        </form>
      ) : (
        <p>Open the Windows app to configure live providers.</p>
      )}
    </details>
  );
}
