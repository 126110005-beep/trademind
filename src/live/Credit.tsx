import { useFeed } from './feed';

/** CoinGecko requires this credit wherever its data is shown. */
export function Credit() {
  const { quotes, error } = useFeed();
  const at = Math.max(0, ...Object.values(quotes).map(q => q.at));
  return (
    <p className="credit" role="status">
      <a href="https://www.coingecko.com" target="_blank" rel="noreferrer">Powered by CoinGecko</a>
      {at > 0 && <> · Bitcoin and Ether prices as of {new Date(at).toLocaleTimeString('en-IN')}</>}
      {error && <> · {error}</>}
    </p>
  );
}
