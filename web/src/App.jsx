import { useEffect, useState } from 'react';
import { fetchSystemHealth } from './services/apiClient';
import { calculateIntervalKwh } from './utils/energyMath';

const ZONE_CARDS = [
  {
    zone: 'Zone 1 · Clients',
    trust: 'Untrusted',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    services: ['React 18 SPA (:3000)', 'Node-RED Meter (:1880)', 'OpenClaw Agent (:18789, Term 3)'],
    rule: 'Talks ONLY to Express API via JWT or X-Ingest-Key.',
  },
  {
    zone: 'Zone 2 · Core Vault',
    trust: 'Trusted',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    services: ['Express API (:5000)', 'MySQL 8.0 (:3306 internal)', 'Python ML FastAPI (:8000 internal)'],
    rule: 'Express is the single door to MySQL. Enforces RBAC, range checks & audit logs.',
  },
  {
    zone: 'Zone 3 · Devices',
    trust: 'Semi-Trusted',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    services: ['Home Assistant (:8123)', 'Eclipse Mosquitto MQTT (:1883)'],
    rule: 'Home Assistant is device state truth. Never touches MySQL directly.',
  },
];

const SEED_DEVICES = [
  { id: 1, label: 'Meeting Room 1 AC', entity: 'climate.meeting_room_ac_1', state: 'cool', watts: 1500 },
  { id: 2, label: 'Study Room Light 1', entity: 'switch.study_light_1', state: 'on', watts: 60 },
  { id: 3, label: 'Lobby Fan 2', entity: 'switch.lobby_fan_2', state: 'off', watts: 75 },
  { id: 4, label: 'Floor 2 Lab AC', entity: 'climate.floor2_lab_ac_1', state: 'cool', watts: 1800 },
  { id: 5, label: 'Floor 2 Corridor Light', entity: 'light.bms_7', state: 'off', watts: 45 },
];

function StatusPill({ label, ok, sublabel }) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-slate-800 bg-slate-950 px-3 py-1 text-xs">
      <span className={`h-2 w-2 rounded-full ${ok ? 'bg-emerald-400' : 'bg-amber-400'}`} />
      <span className="font-medium text-slate-200">{label}</span>
      {sublabel && <span className="text-slate-400">({sublabel})</span>}
    </div>
  );
}

export default function App() {
  const [health, setHealth] = useState({ loading: true, data: null, error: null });

  useEffect(() => {
    let active = true;
    fetchSystemHealth()
      .then((data) => {
        if (active) setHealth({ loading: false, data, error: null });
      })
      .catch((err) => {
        if (active) setHealth({ loading: false, data: null, error: err.message });
      });
    return () => {
      active = false;
    };
  }, []);

  const deps = health.data?.dependencies;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              BMS2 · Phase 2 Development Foundation
            </span>
            <h1 className="text-xl font-bold text-white">
              Campus Building Management System
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {health.loading ? (
              <span className="rounded-full border border-slate-800 bg-slate-950 px-3 py-1 text-xs text-slate-400">
                Probing Zone 2 Core...
              </span>
            ) : health.data ? (
              <>
                <StatusPill label="Express API" ok={true} />
                <StatusPill
                  label="MySQL"
                  ok={Boolean(deps?.mysql?.ok)}
                  sublabel={deps?.mysql?.ok ? 'ready' : 'docker'}
                />
                <StatusPill
                  label="Home Assistant"
                  ok={Boolean(deps?.homeAssistant?.ok)}
                  sublabel={deps?.homeAssistant?.mock ? 'mock' : deps?.homeAssistant?.ok ? 'live' : 'offline'}
                />
                <StatusPill
                  label="ML Service"
                  ok={Boolean(deps?.mlService?.ok)}
                  sublabel={deps?.mlService?.ok ? 'ready' : 'offline'}
                />
              </>
            ) : (
              <StatusPill label="Express API" ok={false} sublabel="offline" />
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        <section className="grid gap-4 md:grid-cols-3">
          {ZONE_CARDS.map((card) => (
            <div
              key={card.zone}
              className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 shadow-sm"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold text-white">{card.zone}</h2>
                <span className={`rounded-full border px-2.5 py-0.5 text-xs ${card.badge}`}>
                  {card.trust}
                </span>
              </div>
              <ul className="mb-4 space-y-1.5 text-sm text-slate-300">
                {card.services.map((svc) => (
                  <li key={svc} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
                    {svc}
                  </li>
                ))}
              </ul>
              <p className="border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                {card.rule}
              </p>
            </div>
          ))}
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Seeded Virtual Building Devices (Phase 2 Foundation Preview)
              </h2>
              <p className="text-xs text-slate-400">
                Mapped 1:1 to Home Assistant entities and 5-minute Node-RED energy intervals
              </p>
            </div>
            <span className="rounded-md bg-slate-800 px-3 py-1 font-mono text-xs text-slate-300">
              Roles: admin · staff · viewer
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">Device</th>
                  <th className="py-2.5 pr-4">HA Entity ID</th>
                  <th className="py-2.5 pr-4">Cached State</th>
                  <th className="py-2.5 pr-4">Power (W)</th>
                  <th className="py-2.5">5-Min Tick (Day kWh)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {SEED_DEVICES.map((dev) => (
                  <tr key={dev.id}>
                    <td className="py-3 pr-4 font-medium text-white">{dev.label}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-300">{dev.entity}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-xs font-medium uppercase ${
                          dev.state === 'off'
                            ? 'bg-slate-800 text-slate-400'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {dev.state}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-slate-300">{dev.watts} W</td>
                    <td className="py-3 font-mono text-xs text-sky-300">
                      {calculateIntervalKwh(dev.watts, dev.state, 1.0)} kWh
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
