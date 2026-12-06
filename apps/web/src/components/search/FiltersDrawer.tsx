import { useMemo, useState, type ReactNode } from 'react';
import { VEHICLE_COLOR_OPTIONS } from '../../data/vehicleColors';
import {
  FEATURE_OPTIONS,
  VEHICLE_GROUPS,
  facetCounts,
  filterListings,
  makeCatalog,
  yearChoices,
  type FilterContext,
  type SearchListing,
} from '../../search/filters';
import {
  DISTANCE_OPTIONS,
  EMPTY_FILTERS,
  KM_OPTIONS,
  SORT_OPTIONS,
  countActiveFilters,
  type SearchFilters,
} from '../../search/searchState';
import Button from '../ui/Button';
import Chip from '../ui/Chip';
import Dialog from '../ui/Dialog';
import { BackIcon, BoltIcon, CheckIcon, ChevronIcon, SearchIcon, TruckIcon } from '../ui/icons';
import Toggle from '../ui/Toggle';

type Props = {
  open: boolean;
  onClose: () => void;
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
  /** Everything the search returned, before filters. */
  rows: SearchListing[];
  ctx: FilterContext;
  placeLabel: string;
};

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="fd-section">
      <div className="fd-section__head">
        <h3>{title}</h3>
        {note ? <span>{note}</span> : null}
      </div>
      {children}
    </section>
  );
}

function CountChip({
  selected,
  count,
  onClick,
  children,
  role,
}: {
  selected: boolean;
  count?: number;
  onClick: () => void;
  children: ReactNode;
  role?: 'radio';
}) {
  const none = count === 0 && !selected;
  return (
    <Chip selected={selected} onClick={onClick} disabled={none} role={role}>
      {children}
      {count != null ? <span className="fd-count">{count}</span> : null}
    </Chip>
  );
}

const money = (n: number) => `$${Math.round(n)}`;

export default function FiltersDrawer({ open, onClose, filters, onChange, rows, ctx, placeLabel }: Props) {
  const [view, setView] = useState<'main' | 'make'>('main');
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  const set = (patch: Partial<SearchFilters>) => onChange({ ...filters, ...patch });

  const matching = useMemo(() => filterListings(rows, filters, ctx), [rows, filters, ctx]);
  const facets = useMemo(() => facetCounts(rows, filters, ctx), [rows, filters, ctx]);
  const catalog = useMemo(() => makeCatalog(filterListings(rows, { ...filters, make: '', model: '' }, ctx)), [rows, filters, ctx]);
  const years = useMemo(() => yearChoices(rows), [rows]);
  const active = countActiveFilters(filters);

  const bounds = useMemo(() => {
    const prices = rows.map((r) => Number(r.pricePerDay) || 0).filter((p) => p > 0);
    if (!prices.length) return { min: 0, max: 200 };
    const min = Math.floor(Math.min(...prices) / 5) * 5;
    let max = Math.ceil(Math.max(...prices) / 5) * 5;
    if (max - min < 10) max = min + 10;
    return { min, max };
  }, [rows]);
  const lo = Math.max(bounds.min, filters.priceMin ?? bounds.min);
  const hi = Math.min(bounds.max, filters.priceMax ?? bounds.max);

  const close = () => {
    setView('main');
    onClose();
  };

  const setPrice = (nextLo: number, nextHi: number) =>
    set({
      priceMin: nextLo <= bounds.min ? null : nextLo,
      priceMax: nextHi >= bounds.max ? null : nextHi,
    });

  const makeLabel = filters.make ? (catalog.find((m) => m.key === filters.make.toLowerCase())?.name ?? filters.make) : 'Any make';
  const selectedMake = catalog.find((m) => m.key === filters.make.toLowerCase());
  const modelLabel = filters.model ? (selectedMake?.models.find((m) => m.key === filters.model.toLowerCase())?.name ?? filters.model) : 'Any model';

  const foot = (
    <div className="fd-foot">
      <Button variant="link" onClick={() => onChange({ ...EMPTY_FILTERS, sort: 'best' })} disabled={active === 0}>
        Clear all
      </Button>
      <Button onClick={close}>
        Show {matching.length} {matching.length === 1 ? 'ride' : 'rides'}
      </Button>
    </div>
  );

  const features = showAllFeatures ? FEATURE_OPTIONS : FEATURE_OPTIONS.slice(0, 6);

  return (
    <Dialog
      open={open}
      onClose={close}
      title={view === 'make' ? 'Make and model' : 'Filters'}
      variant="drawer"
      titleExtra={view === 'main' && active > 0 ? <span className="fd-badge" aria-label={`${active} filters on`}>{active}</span> : null}
    >
      {view === 'make' ? (
        <MakeModelView
          catalog={catalog}
          make={filters.make}
          model={filters.model}
          place={placeLabel}
          onBack={() => setView('main')}
          onPick={(make, model) => set({ make, model })}
        />
      ) : (
      <>
      <div className="fd-body">
        <Section title="Sort by">
          <div className="ui-chips" role="radiogroup" aria-label="Sort by">
            {SORT_OPTIONS.map((o) => (
              <Chip key={o.value} role="radio" selected={filters.sort === o.value} onClick={() => set({ sort: o.value })}>
                {o.label}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="Price per day" note={`${money(lo)} – ${money(hi)}${hi >= bounds.max ? '+' : ''} · includes fees`}>
          <div className="fd-range">
            <div className="fd-range__track" aria-hidden="true">
              <span style={{ left: `${((lo - bounds.min) / (bounds.max - bounds.min)) * 100}%`, right: `${100 - ((hi - bounds.min) / (bounds.max - bounds.min)) * 100}%` }} />
            </div>
            <input type="range" aria-label="Lowest price per day" min={bounds.min} max={bounds.max} step={5} value={lo} onChange={(e) => setPrice(Math.min(Number(e.target.value), hi - 5), hi)} />
            <input type="range" aria-label="Highest price per day" min={bounds.min} max={bounds.max} step={5} value={hi} onChange={(e) => setPrice(lo, Math.max(Number(e.target.value), lo + 5))} />
          </div>
          <div className="fd-range__ends">
            <span>{money(bounds.min)}</span>
            <span>{money(bounds.max)}+</span>
          </div>
        </Section>

        <Section title="Distance" note={placeLabel ? `From ${placeLabel}` : undefined}>
          <div className="ui-chips" role="radiogroup" aria-label="Distance">
            {DISTANCE_OPTIONS.map((o) => (
              <Chip key={o.value} role="radio" selected={filters.distance === o.value} onClick={() => set({ distance: o.value })}>
                {o.label}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="Quick picks">
          <div className="fd-quick">
            <div className="fd-quick__row">
              <span className="fd-quick__icon"><BoltIcon size={20} /></span>
              <span className="fd-quick__text">
                <b>Book instantly</b>
                <span>{facets.instant === 0 && !filters.instant ? 'No rides here offer this' : 'No waiting for the host'}</span>
              </span>
              <Toggle label="Book instantly" checked={filters.instant} disabled={facets.instant === 0 && !filters.instant} onChange={(v) => set({ instant: v })} />
            </div>
            <div className="fd-quick__row">
              <span className="fd-quick__icon"><TruckIcon size={20} /></span>
              <span className="fd-quick__text">
                <b>Delivery</b>
                <span>{facets.delivery === 0 && !filters.delivery ? 'No rides here offer this' : 'Host drops it off to you'}</span>
              </span>
              <Toggle label="Delivery" checked={filters.delivery} disabled={facets.delivery === 0 && !filters.delivery} onChange={(v) => set({ delivery: v })} />
            </div>
          </div>
        </Section>

        <Section title="Vehicle type">
          <div className="ui-chips" role="group" aria-label="Vehicle type">
            {VEHICLE_GROUPS.map((g) => (
              <CountChip
                key={g.value}
                selected={filters.types.includes(g.value)}
                count={facets.type[g.value] ?? 0}
                onClick={() => set({ types: filters.types.includes(g.value) ? filters.types.filter((t) => t !== g.value) : [...filters.types, g.value] })}
              >
                {g.label}
              </CountChip>
            ))}
          </div>
        </Section>

        <Section title="Features" note={filters.features.length ? `${filters.features.length} selected` : undefined}>
          <div className="fd-tiles" role="group" aria-label="Features">
            {features.map((f) => {
              const on = filters.features.includes(f.value);
              const n = facets.feature[f.value] ?? 0;
              return (
                <button
                  key={f.value}
                  type="button"
                  className={`fd-tile${on ? ' is-on' : ''}`}
                  aria-pressed={on}
                  disabled={n === 0 && !on}
                  onClick={() => set({ features: on ? filters.features.filter((x) => x !== f.value) : [...filters.features, f.value] })}
                >
                  <span>{f.label}</span>
                  <span className="fd-count">{n}</span>
                </button>
              );
            })}
          </div>
          <button type="button" className="fd-more" onClick={() => setShowAllFeatures((v) => !v)}>
            {showAllFeatures ? 'Show fewer' : `Show all ${FEATURE_OPTIONS.length} features`}
          </button>
        </Section>

        <Section title="Make and model">
          <div className="fd-selects">
            <button type="button" className="fd-select" onClick={() => setView('make')} disabled={catalog.length === 0 && !filters.make}>
              <span className="fd-select__cap">Make</span>
              <span className="fd-select__value">{makeLabel}</span>
              <ChevronIcon size={16} />
            </button>
            <button type="button" className="fd-select" onClick={() => setView('make')} disabled={!filters.make}>
              <span className="fd-select__cap">Model</span>
              <span className="fd-select__value">{modelLabel}</span>
              <ChevronIcon size={16} />
            </button>
          </div>
        </Section>

        <Section title="Year">
          <div className="fd-selects">
            <label className="fd-select">
              <span className="fd-select__cap">From</span>
              <select className="fd-select__native" value={filters.yearFrom} disabled={years.length === 0} onChange={(e) => set({ yearFrom: e.target.value })}>
                <option value="">Any</option>
                {[...years].reverse().map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
            <label className="fd-select">
              <span className="fd-select__cap">To</span>
              <select className="fd-select__native" value={filters.yearTo} disabled={years.length === 0} onChange={(e) => set({ yearTo: e.target.value })}>
                <option value="">Any</option>
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
          </div>
        </Section>

        <Section title="Colour" note={filters.color || 'Any'}>
          <div className="fd-swatches" role="group" aria-label="Colour">
            {VEHICLE_COLOR_OPTIONS.map((c) => {
              const key = c.name.toLowerCase();
              const n = facets.color[key] ?? (key === 'gray' ? facets.color.grey ?? 0 : 0);
              const on = filters.color.toLowerCase() === key;
              return (
                <button
                  key={c.name}
                  type="button"
                  className={`fd-swatch${on ? ' is-on' : ''}`}
                  style={{ ['--swatch' as string]: c.hex }}
                  aria-label={`${c.name}, ${n} ${n === 1 ? 'ride' : 'rides'}`}
                  aria-pressed={on}
                  title={`${c.name} · ${n}`}
                  disabled={n === 0 && !on}
                  onClick={() => set({ color: on ? '' : c.name })}
                >
                  {on ? <CheckIcon size={14} /> : null}
                </button>
              );
            })}
          </div>
        </Section>

        <Section title="Transmission">
          <div className="ui-chips" role="radiogroup" aria-label="Transmission">
            <Chip role="radio" selected={!filters.transmission} onClick={() => set({ transmission: '' })}>Any</Chip>
            {['Automatic', 'Manual'].map((t) => (
              <CountChip key={t} role="radio" selected={filters.transmission.toLowerCase() === t.toLowerCase()} count={facets.transmission[t.toLowerCase()] ?? 0} onClick={() => set({ transmission: t })}>
                {t}
              </CountChip>
            ))}
          </div>
        </Section>

        <Section title="Fuel type">
          <div className="ui-chips" role="radiogroup" aria-label="Fuel type">
            <Chip role="radio" selected={!filters.fuel} onClick={() => set({ fuel: '' })}>Any</Chip>
            {[
              ['Gasoline', 'gasoline'],
              ['Diesel', 'diesel'],
              ['Hybrid', 'hybrid'],
              ['Plug-in hybrid', 'plug-in hybrid'],
              ['Electric', 'electric'],
            ].map(([label, key]) => (
              <CountChip key={key} role="radio" selected={filters.fuel.toLowerCase() === key} count={facets.fuel[key!] ?? 0} onClick={() => set({ fuel: key! })}>
                {label}
              </CountChip>
            ))}
          </div>
        </Section>

        <Section title="Kilometres per day" note="Included in the price">
          <div className="ui-chips" role="radiogroup" aria-label="Kilometres per day">
            <Chip role="radio" selected={!filters.km} onClick={() => set({ km: '' })}>Any</Chip>
            {KM_OPTIONS.map((o) => (
              <CountChip key={o.value} role="radio" selected={filters.km === o.value} count={facets.km[o.value] ?? 0} onClick={() => set({ km: o.value })}>
                {o.label}
              </CountChip>
            ))}
          </div>
        </Section>
      </div>
      {foot}
      </>
      )}
    </Dialog>
  );
}

function MakeModelView({
  catalog,
  make,
  model,
  place,
  onBack,
  onPick,
}: {
  catalog: ReturnType<typeof makeCatalog>;
  make: string;
  model: string;
  place: string;
  onBack: () => void;
  onPick: (make: string, model: string) => void;
}) {
  const [query, setQuery] = useState('');
  const shown = catalog.filter((m) => m.name.toLowerCase().includes(query.trim().toLowerCase()));
  const chosen = catalog.find((m) => m.key === make.toLowerCase());
  return (
    <>
      <div className="fd-body">
        <button type="button" className="fd-back" onClick={onBack}>
          <BackIcon size={18} /> Filters
        </button>
        <label className="fd-search">
          <SearchIcon size={18} />
          <span className="ui-sr-only">Search makes</span>
          <input type="search" placeholder="Search makes" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {chosen ? (
          <div className="fd-models">
            <b>{chosen.name} models</b>
            <div className="ui-chips" role="radiogroup" aria-label={`${chosen.name} models`}>
              <Chip role="radio" selected={!model} onClick={() => onPick(make, '')}>Any {chosen.name}</Chip>
              {chosen.models.map((m) => (
                <Chip key={m.key} role="radio" selected={model.toLowerCase() === m.key} onClick={() => onPick(make, m.key)}>
                  {m.name} · {m.count}
                </Chip>
              ))}
            </div>
          </div>
        ) : null}
        <h3 className="fd-makes__title">{place ? `Makes in ${place}` : 'Makes'}</h3>
        {catalog.length === 0 ? <p className="fd-empty">No makes listed for rides here.</p> : null}
        <ul className="fd-makes" role="radiogroup" aria-label="Make">
          <li>
            <button type="button" role="radio" aria-checked={!make} className={`fd-make${!make ? ' is-on' : ''}`} onClick={() => onPick('', '')}>
              <span>Any make</span>
            </button>
          </li>
          {shown.map((m) => (
            <li key={m.key}>
              <button type="button" role="radio" aria-checked={make.toLowerCase() === m.key} className={`fd-make${make.toLowerCase() === m.key ? ' is-on' : ''}`} onClick={() => onPick(m.key, make.toLowerCase() === m.key ? model : '')}>
                <span>{m.name}</span>
                <span className="fd-make__n">{m.count} {m.count === 1 ? 'ride' : 'rides'}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="fd-foot">
        <Button variant="link" onClick={() => onPick('', '')}>Any make</Button>
        <Button onClick={onBack}>Done</Button>
      </div>
    </>
  );
}
