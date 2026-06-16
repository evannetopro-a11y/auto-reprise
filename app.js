import React, { useState, useEffect, useCallback } from 'react';
import { createRoot } from 'react-dom/client';

// ─── Constants ───────────────────────────────────────────────────────────────

const STORAGE_KEY_API = 'autoreprise_api_key';
const STORAGE_KEY_HISTORY = 'autoreprise_history';
const MAX_HISTORY = 10;
const MODEL = 'claude-sonnet-4-6';

const CONDITION_SECTIONS = [
  {
    id: 'carrosserie',
    label: 'Carrosserie',
    color: 'text-blue-400',
    badge: 'bg-blue-400/20 text-blue-400',
    icon: '🚗',
    items: [
      { id: 'rayures', label: 'Rayures / impacts' },
      { id: 'bosses', label: 'Bosses / enfoncements' },
      { id: 'parechocs', label: 'Pare-chocs AV / AR' },
      { id: 'vitres', label: 'Vitres / optiques' },
      { id: 'jantes', label: 'Jantes' },
    ],
  },
  {
    id: 'mecanique',
    label: 'Mécanique',
    color: 'text-yellow-400',
    badge: 'bg-yellow-400/20 text-yellow-400',
    icon: '⚙️',
    items: [
      { id: 'revision', label: 'Révisions (carnet)' },
      { id: 'courroie', label: 'Courroie distribution' },
      { id: 'freins', label: 'Freins' },
      { id: 'pneus', label: 'Pneumatiques (4 roues)' },
      { id: 'clim', label: 'Climatisation' },
      { id: 'voyants', label: 'Voyants tableau de bord' },
    ],
  },
  {
    id: 'interieur',
    label: 'Intérieur',
    color: 'text-green-400',
    badge: 'bg-green-400/20 text-green-400',
    icon: '🪑',
    items: [
      { id: 'sieges', label: 'Sièges / sellerie' },
      { id: 'tableau', label: 'TB de bord / plastiques' },
      { id: 'moquettes', label: 'Moquettes / tapis' },
      { id: 'electronique', label: 'Équipements électroniques' },
    ],
  },
];

const RATING_LABELS = ['', 'Mauvais', 'Médiocre', 'Correct', 'Bon', 'Excellent'];
const RATING_COLORS = ['', 'text-red-500', 'text-orange-500', 'text-yellow-400', 'text-lime-400', 'text-green-400'];

function initConditions() {
  const c = {};
  CONDITION_SECTIONS.forEach(s => s.items.forEach(i => (c[i.id] = 3)));
  return c;
}

// ─── Claude API Service ───────────────────────────────────────────────────────

async function callClaude(apiKey, messages, systemPrompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
      'anthropic-dangerous-direct-browser-calls': 'true',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1024,
      system: systemPrompt,
      messages,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Erreur API (${res.status})`);
  }
  const data = await res.json();
  return data.content[0].text;
}

async function analyzeVehicle(apiKey, plate) {
  const system = `Tu es un expert automobile français. À partir d'une plaque d'immatriculation française (format AA-123-AA ou anciens formats), identifie le véhicule. Réponds UNIQUEMENT avec un objet JSON valide, sans markdown, sans backticks. Format exact:
{"marque":"...","modele":"...","annee":0,"motorisation":"...","found":true}
Si la plaque est inconnue ou invalide, retourne: {"found":false,"message":"..."}`;

  const text = await callClaude(apiKey, [
    { role: 'user', content: `Plaque d'immatriculation : ${plate}` },
  ], system);

  const json = text.trim().replace(/^```(?:json)?|```$/g, '').trim();
  return JSON.parse(json);
}

async function estimatePrice(apiKey, vehicle, conditions) {
  const condLines = CONDITION_SECTIONS.map(s =>
    s.label + ':\n' + s.items.map(i =>
      `  - ${i.label}: ${conditions[i.id]}/5 (${RATING_LABELS[conditions[i.id]]})`
    ).join('\n')
  ).join('\n');

  const system = `Tu es un expert en estimation de reprise de véhicules d'occasion pour un professionnel automobile en France. Analyse le véhicule et son état, puis fournis une estimation précise et réaliste. Réponds UNIQUEMENT avec un objet JSON valide, sans markdown, sans backticks, sans commentaires.`;

  const prompt = `Véhicule : ${vehicle.marque} ${vehicle.modele} ${vehicle.annee} — ${vehicle.motorisation}

État du véhicule (notation 1=mauvais à 5=excellent) :
${condLines}

Fournis une estimation de reprise au format JSON exact (tous les montants en euros, nombres entiers) :
{
  "vehicule": {"marque":"${vehicle.marque}","modele":"${vehicle.modele}","annee":${vehicle.annee},"motorisation":"${vehicle.motorisation}"},
  "prix_marche_argus": 0,
  "prix_marche_leboncoin": 0,
  "prix_marche_lacentrale": 0,
  "prix_marche_moyen": 0,
  "frais_remise_en_etat": [
    {"poste":"...","montant_min":0,"montant_max":0}
  ],
  "total_frais_min": 0,
  "total_frais_max": 0,
  "marge_professionnelle": 0,
  "prix_reprise_conseille": 0,
  "prix_reprise_max_absolu": 0,
  "commentaire": "...",
  "points_attention": ["..."]
}`;

  const text = await callClaude(apiKey, [
    { role: 'user', content: prompt },
  ], system);

  const json = text.trim().replace(/^```(?:json)?|```$/g, '').trim();
  return JSON.parse(json);
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatEur(n) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
}

function formatPlate(raw) {
  const clean = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (clean.length <= 2) return clean;
  if (clean.length <= 5) return clean.slice(0, 2) + '-' + clean.slice(2);
  return clean.slice(0, 2) + '-' + clean.slice(2, 5) + '-' + clean.slice(5, 7);
}

function isValidPlate(plate) {
  return /^[A-Z]{2}-\d{3}-[A-Z]{2}$/.test(plate);
}

function saveToHistory(entry) {
  const history = JSON.parse(localStorage.getItem(STORAGE_KEY_HISTORY) || '[]');
  history.unshift({ ...entry, id: Date.now(), date: new Date().toISOString() });
  localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(history.slice(0, MAX_HISTORY)));
}

function getHistory() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY_HISTORY) || '[]');
}

// ─── Components ──────────────────────────────────────────────────────────────

function ApiKeySetup({ onSave }) {
  const [key, setKey] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [testing, setTesting] = useState(false);

  async function handleSave() {
    if (!key.trim().startsWith('sk-ant-')) {
      setError('La clé doit commencer par "sk-ant-"');
      return;
    }
    setTesting(true);
    setError('');
    try {
      await callClaude(key.trim(), [{ role: 'user', content: 'Réponds juste "ok"' }], 'Réponds uniquement "ok".');
      localStorage.setItem(STORAGE_KEY_API, key.trim());
      onSave(key.trim());
    } catch (e) {
      setError('Clé invalide : ' + e.message);
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md fade-in">
        <div className="text-center mb-8">
          <div className="text-5xl mb-4">🔑</div>
          <h1 className="text-2xl font-bold text-white mb-2">Configuration API</h1>
          <p className="text-gray-400 text-sm leading-relaxed">
            Entrez votre clé API Anthropic pour utiliser l'application.<br/>
            Elle sera stockée localement dans votre navigateur.
          </p>
        </div>
        <div className="card p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Clé API Anthropic</label>
            <div className="relative">
              <input
                type={show ? 'text' : 'password'}
                value={key}
                onChange={e => setKey(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSave()}
                placeholder="sk-ant-api03-..."
                className="w-full px-4 py-3 pr-12 text-sm font-mono"
              />
              <button
                onClick={() => setShow(!show)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
                aria-label={show ? 'Masquer' : 'Afficher'}
              >
                {show ? '🙈' : '👁️'}
              </button>
            </div>
          </div>
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm">
              {error}
            </div>
          )}
          <button
            onClick={handleSave}
            disabled={!key.trim() || testing}
            className="btn-primary w-full py-3 text-base"
          >
            {testing ? 'Vérification...' : 'Valider et continuer →'}
          </button>
          <p className="text-xs text-gray-500 text-center">
            Obtenez votre clé sur{' '}
            <span className="text-orange-400">console.anthropic.com</span>
          </p>
        </div>
      </div>
    </div>
  );
}

function PlateInput({ onVehicleFound, apiKey }) {
  const [plate, setPlate] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function handleChange(e) {
    const formatted = formatPlate(e.target.value);
    if (formatted.length <= 9) setPlate(formatted);
    setError('');
  }

  async function handleAnalyze() {
    if (!isValidPlate(plate)) {
      setError('Format invalide. Utilisez le format AA-123-AA');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const vehicle = await analyzeVehicle(apiKey, plate);
      if (!vehicle.found) {
        setError(vehicle.message || 'Véhicule introuvable pour cette plaque.');
        return;
      }
      onVehicleFound({ ...vehicle, plate });
    } catch (e) {
      setError('Erreur : ' + e.message);
    } finally {
      setLoading(false);
    }
  }

  const valid = isValidPlate(plate);

  return (
    <div className="fade-in">
      <div className="text-center mb-8">
        <h2 className="text-xl font-semibold text-white mb-1">Identifier le véhicule</h2>
        <p className="text-gray-400 text-sm">Entrez la plaque d'immatriculation française</p>
      </div>
      <div className="card p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-3">Plaque d'immatriculation</label>
          <div className="relative">
            <input
              type="text"
              value={plate}
              onChange={handleChange}
              onKeyDown={e => e.key === 'Enter' && valid && handleAnalyze()}
              placeholder="AA-123-AA"
              maxLength={9}
              aria-label="Numéro de plaque"
              className="plate-input w-full px-5 py-4 text-center tracking-widest"
            />
            {valid && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-green-400 text-xl">✓</span>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-2 text-center">Format : AB-123-CD</p>
        </div>
        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm">
            ⚠️ {error}
          </div>
        )}
        <button
          onClick={handleAnalyze}
          disabled={!valid || loading}
          className="btn-primary w-full py-3 text-base flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <div className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />
              Identification en cours...
            </>
          ) : (
            '🔍 Identifier le véhicule'
          )}
        </button>
      </div>
    </div>
  );
}

function StarRating({ value, onChange, itemId }) {
  return (
    <div className="flex gap-1" role="group" aria-label={`Note pour ${itemId}`}>
      {[1, 2, 3, 4, 5].map(star => (
        <button
          key={star}
          className="star-btn"
          onClick={() => onChange(star)}
          aria-label={`${star} — ${RATING_LABELS[star]}`}
          title={RATING_LABELS[star]}
        >
          <span style={{ color: star <= value ? '#f97316' : '#3a3a3c' }}>★</span>
        </button>
      ))}
    </div>
  );
}

function ConditionForm({ vehicle, onEstimate, apiKey, onBack }) {
  const [conditions, setConditions] = useState(initConditions);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mileage, setMileage] = useState('');

  function setRating(id, val) {
    setConditions(prev => ({ ...prev, [id]: val }));
  }

  async function handleEstimate() {
    setLoading(true);
    setError('');
    try {
      const vehicleData = { ...vehicle, kilometrage: mileage ? parseInt(mileage) : null };
      const result = await estimatePrice(apiKey, vehicleData, conditions);
      saveToHistory({ plate: vehicle.plate, vehicle: vehicleData, conditions, result });
      onEstimate(result, vehicleData);
    } catch (e) {
      setError('Erreur d\'estimation : ' + e.message);
    } finally {
      setLoading(false);
    }
  }

  const avgScore = (Object.values(conditions).reduce((a, b) => a + b, 0) / Object.values(conditions).length).toFixed(1);

  return (
    <div className="fade-in space-y-4">
      <div className="card p-4 flex items-center gap-4">
        <div className="text-3xl">🚘</div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-white">{vehicle.marque} {vehicle.modele}</p>
          <p className="text-sm text-gray-400">{vehicle.annee} · {vehicle.motorisation}</p>
          <p className="text-xs text-orange-400 font-mono mt-0.5">{vehicle.plate}</p>
        </div>
        <button onClick={onBack} className="text-gray-500 hover:text-white transition-colors text-sm no-print">✎ Modifier</button>
      </div>

      <div className="card p-4">
        <label className="block text-sm font-medium text-gray-300 mb-2">Kilométrage (optionnel)</label>
        <input
          type="text"
          value={mileage}
          onChange={e => setMileage(e.target.value.replace(/\D/g, ''))}
          placeholder="Ex: 85000"
          className="w-full px-4 py-2.5 text-sm"
        />
      </div>

      <div className="flex items-center justify-between px-1">
        <h3 className="text-sm font-semibold text-gray-300">État du véhicule</h3>
        <span className="text-sm text-orange-400 font-semibold">Moy. {avgScore}/5</span>
      </div>

      {CONDITION_SECTIONS.map(section => (
        <div key={section.id} className="card p-4 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <span>{section.icon}</span>
            <span className={`section-badge ${section.badge}`}>{section.label}</span>
          </div>
          {section.items.map(item => (
            <div key={item.id} className="flex items-center justify-between gap-3">
              <span className="text-sm text-gray-300 flex-1 min-w-0 truncate">{item.label}</span>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-xs font-medium w-16 text-right ${RATING_COLORS[conditions[item.id]]}`}>
                  {RATING_LABELS[conditions[item.id]]}
                </span>
                <StarRating value={conditions[item.id]} onChange={v => setRating(item.id, v)} itemId={item.label} />
              </div>
            </div>
          ))}
        </div>
      ))}

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm">
          ⚠️ {error}
        </div>
      )}

      <button
        onClick={handleEstimate}
        disabled={loading}
        className="btn-primary w-full py-4 text-base flex items-center justify-center gap-2"
      >
        {loading ? (
          <>
            <div className="spinner" style={{ width: 22, height: 22, borderWidth: 2 }} />
            Estimation en cours...
          </>
        ) : (
          '💶 Estimer le prix de reprise'
        )}
      </button>
    </div>
  );
}

function EstimationResult({ result, vehicle, onNew }) {
  return (
    <div className="fade-in space-y-4">
      {/* Vehicle header */}
      <div className="card p-4 flex items-center gap-3">
        <div className="text-3xl">🚘</div>
        <div>
          <p className="font-bold text-white">{vehicle.marque} {vehicle.modele} {vehicle.annee}</p>
          <p className="text-sm text-gray-400">{vehicle.motorisation}
            {vehicle.kilometrage ? ` · ${vehicle.kilometrage.toLocaleString('fr-FR')} km` : ''}</p>
          <p className="text-xs text-orange-400 font-mono">{vehicle.plate}</p>
        </div>
      </div>

      {/* PRIX DE REPRISE CONSEILLÉ — hero */}
      <div className="price-hero p-6 text-center">
        <p className="text-xs font-semibold tracking-widest text-orange-400 uppercase mb-1">Prix de reprise conseillé</p>
        <p className="text-5xl font-extrabold text-white mb-1">{formatEur(result.prix_reprise_conseille)}</p>
        <p className="text-sm text-gray-400">Maximum absolu : <span className="text-white font-semibold">{formatEur(result.prix_reprise_max_absolu)}</span></p>
      </div>

      {/* Market prices */}
      <div className="card p-4 space-y-3">
        <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">Prix du marché</h3>
        {[
          ['Argus', result.prix_marche_argus],
          ['LeBonCoin', result.prix_marche_leboncoin],
          ['LaCaravane', result.prix_marche_lacentrale],
        ].map(([label, val]) => (
          <div key={label} className="flex items-center justify-between">
            <span className="text-sm text-gray-400">{label}</span>
            <span className="font-semibold text-white">{formatEur(val)}</span>
          </div>
        ))}
        <div className="flex items-center justify-between border-t border-gray-700 pt-2 mt-2">
          <span className="text-sm font-medium text-gray-200">Moyenne marché</span>
          <span className="font-bold text-orange-400 text-lg">{formatEur(result.prix_marche_moyen)}</span>
        </div>
      </div>

      {/* Repair costs */}
      {result.frais_remise_en_etat?.length > 0 && (
        <div className="card p-4 space-y-2">
          <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-3">Frais de remise en état</h3>
          {result.frais_remise_en_etat.map((f, i) => (
            <div key={i} className="repair-row flex items-center justify-between px-2 py-1.5 rounded">
              <span className="text-sm text-gray-300 flex-1">{f.poste}</span>
              <span className="text-sm font-medium text-white ml-4">
                {formatEur(f.montant_min)} – {formatEur(f.montant_max)}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between border-t border-gray-700 pt-2 mt-2">
            <span className="text-sm font-medium text-gray-200">Total estimé</span>
            <span className="font-bold text-red-400">{formatEur(result.total_frais_min)} – {formatEur(result.total_frais_max)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-400">Marge professionnelle</span>
            <span className="font-semibold text-yellow-400">{formatEur(result.marge_professionnelle)}</span>
          </div>
        </div>
      )}

      {/* Attention points */}
      {result.points_attention?.length > 0 && (
        <div className="card p-4 space-y-2">
          <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-2">⚠️ Points d'attention</h3>
          {result.points_attention.map((pt, i) => (
            <div key={i} className="flex gap-2 text-sm text-gray-300">
              <span className="text-orange-400 shrink-0">•</span>
              <span>{pt}</span>
            </div>
          ))}
        </div>
      )}

      {/* Comment */}
      {result.commentaire && (
        <div className="card-sm p-4">
          <p className="text-xs text-gray-400 leading-relaxed italic">{result.commentaire}</p>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3 no-print">
        <button onClick={() => window.print()} className="btn-secondary flex-1 py-3 text-sm">
          🖨️ Exporter PDF
        </button>
        <button onClick={onNew} className="btn-primary flex-1 py-3 text-sm">
          + Nouvelle estimation
        </button>
      </div>
    </div>
  );
}

function HistoryItem({ entry, onLoad }) {
  const d = new Date(entry.date);
  const dateStr = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeStr = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return (
    <button
      onClick={() => onLoad(entry)}
      className="card w-full text-left p-4 hover:border-orange-500/50 transition-all duration-200 active:scale-[0.98]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-white text-sm">
            {entry.vehicle.marque} {entry.vehicle.modele} {entry.vehicle.annee}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">{entry.vehicle.motorisation}</p>
          <p className="text-xs text-orange-400 font-mono mt-1">{entry.plate}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="font-bold text-orange-400">{formatEur(entry.result.prix_reprise_conseille)}</p>
          <p className="text-xs text-gray-500 mt-1">{dateStr} {timeStr}</p>
        </div>
      </div>
    </button>
  );
}

function History({ onLoad }) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    setItems(getHistory());
  }, []);

  if (items.length === 0) {
    return (
      <div className="text-center py-16 fade-in">
        <div className="text-5xl mb-4">📂</div>
        <p className="text-gray-400 text-sm">Aucune estimation enregistrée</p>
        <p className="text-gray-600 text-xs mt-2">Les 10 dernières estimations apparaîtront ici</p>
      </div>
    );
  }

  return (
    <div className="fade-in space-y-3">
      <p className="text-xs text-gray-500 text-right">{items.length} / {MAX_HISTORY} estimations</p>
      {items.map(entry => (
        <HistoryItem key={entry.id} entry={entry} onLoad={onLoad} />
      ))}
    </div>
  );
}

// ─── App Shell ───────────────────────────────────────────────────────────────

function App() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(STORAGE_KEY_API) || '');
  const [tab, setTab] = useState('estimate'); // 'estimate' | 'history'
  const [step, setStep] = useState('plate'); // 'plate' | 'condition' | 'result'
  const [vehicle, setVehicle] = useState(null);
  const [result, setResult] = useState(null);

  function handleVehicleFound(v) {
    setVehicle(v);
    setStep('condition');
  }

  function handleEstimate(res, veh) {
    setResult(res);
    setVehicle(veh);
    setStep('result');
  }

  function handleNewEstimation() {
    setStep('plate');
    setVehicle(null);
    setResult(null);
  }

  function handleHistoryLoad(entry) {
    setVehicle(entry.vehicle);
    setResult(entry.result);
    setStep('result');
    setTab('estimate');
  }

  function handleLogout() {
    if (confirm('Supprimer la clé API stockée ?')) {
      localStorage.removeItem(STORAGE_KEY_API);
      setApiKey('');
    }
  }

  if (!apiKey) {
    return <ApiKeySetup onSave={setApiKey} />;
  }

  return (
    <div className="min-h-screen" style={{ background: '#0d0d0d' }}>
      {/* Header */}
      <header className="sticky top-0 z-10 no-print" style={{ background: 'rgba(13,13,13,0.95)', backdropFilter: 'blur(12px)', borderBottom: '1px solid #2c2c2e' }}>
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-orange-500 text-xl">🏎</span>
            <div>
              <p className="text-white font-bold text-sm leading-none">AutoReprise</p>
              <p className="text-orange-400 text-xs font-semibold">Pro</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setTab('estimate')}
              className={`tab-btn text-sm ${tab === 'estimate' ? 'active' : ''}`}
            >
              Estimation
            </button>
            <button
              onClick={() => setTab('history')}
              className={`tab-btn text-sm ${tab === 'history' ? 'active' : ''}`}
            >
              Historique
            </button>
            <button
              onClick={handleLogout}
              className="ml-2 text-gray-600 hover:text-gray-400 transition-colors text-xs"
              title="Déconnecter clé API"
            >
              🔓
            </button>
          </div>
        </div>

        {/* Step indicator */}
        {tab === 'estimate' && (
          <div className="max-w-lg mx-auto px-4 pb-2 flex gap-1">
            {['plate', 'condition', 'result'].map((s, i) => (
              <div
                key={s}
                className={`h-0.5 flex-1 rounded-full transition-all duration-300 ${
                  ['plate', 'condition', 'result'].indexOf(step) >= i ? 'bg-orange-500' : 'bg-gray-700'
                }`}
              />
            ))}
          </div>
        )}
      </header>

      {/* Content */}
      <main className="max-w-lg mx-auto px-4 py-6 pb-10">
        {tab === 'estimate' && (
          <>
            {step === 'plate' && (
              <PlateInput onVehicleFound={handleVehicleFound} apiKey={apiKey} />
            )}
            {step === 'condition' && vehicle && (
              <ConditionForm
                vehicle={vehicle}
                onEstimate={handleEstimate}
                apiKey={apiKey}
                onBack={() => setStep('plate')}
              />
            )}
            {step === 'result' && result && (
              <EstimationResult result={result} vehicle={vehicle} onNew={handleNewEstimation} />
            )}
          </>
        )}
        {tab === 'history' && (
          <History onLoad={handleHistoryLoad} />
        )}
      </main>
    </div>
  );
}

// ─── Mount ───────────────────────────────────────────────────────────────────

const root = createRoot(document.getElementById('app'));
root.render(<App />);
