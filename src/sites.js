/** Site keys; DB name defaults to each key unless DB_NAME_<KEY> is set. */
export const SITES = [
  "atl",
  "dca",
  "ewr",
  "den",
  "phx",
  "rdu",
  "sfo",
  "sfoshuttle",
];

export function envKeyForSite(site) {
  return `DATABASE_URL_${site.toUpperCase()}`;
}
