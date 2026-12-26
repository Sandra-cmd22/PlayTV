interface Props {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}

export function SearchBar({ value, onChange, placeholder }: Props) {
  return (
    <div className="search-bar">
      <label className="sr-only" htmlFor="catalog-search">
        Buscar
      </label>
      <input
        id="catalog-search"
        className="search-bar__input"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || 'Buscar por título, ano ou gênero…'}
        autoComplete="off"
      />
    </div>
  );
}