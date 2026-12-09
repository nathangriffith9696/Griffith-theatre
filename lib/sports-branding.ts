import type { Screen, Settings } from './theatre'

export const leagues = ['NFL', 'NCAA Football', 'NBA', 'NCAA Basketball'] as const
export type League = typeof leagues[number]

export type TeamBrand = {
  id: string
  league: League
  city: string
  name: string
  fullName: string
  code: string
  primary: string
  secondary: string
  accent: string
  text: string
  logo: string
  alternateLogo?: string
  bundledLogo?: string
  color: string
}

export type SportsTheme = {
  name: string
  background: string
  primary: string
  secondary: string
  accent: string
  text: string
  team: TeamBrand | null
  source: 'custom' | 'favorite' | 'home' | 'neutral'
}

type TeamRow = readonly [
  slug: string,
  city: string,
  name: string,
  code: string,
  primary: string,
  secondary: string,
  accent: string,
  artwork?: string,
]

const nfl: readonly TeamRow[] = [
  ['cin', 'Cincinnati', 'Bengals', 'CIN', '#fb4f14', '#000000', '#ff763f'],
  ['cle', 'Cleveland', 'Browns', 'CLE', '#ff3c00', '#311d00', '#ff8d57'],
  ['det', 'Detroit', 'Lions', 'DET', '#0076b6', '#b0b7bc', '#67bfff'],
  ['gb', 'Green Bay', 'Packers', 'GB', '#203731', '#ffb612', '#ffc52e'],
  ['pit', 'Pittsburgh', 'Steelers', 'PIT', '#101820', '#ffb612', '#ffcf42'],
  ['bal', 'Baltimore', 'Ravens', 'BAL', '#241773', '#000000', '#b69bef'],
  ['buf', 'Buffalo', 'Bills', 'BUF', '#00338d', '#c60c30', '#6ca6ff'],
  ['mia', 'Miami', 'Dolphins', 'MIA', '#008e97', '#fc4c02', '#48d7d9'],
  ['kc', 'Kansas City', 'Chiefs', 'KC', '#e31837', '#ffb81c', '#ff6478'],
  ['den', 'Denver', 'Broncos', 'DEN', '#fb4f14', '#002244', '#ff8e63'],
  ['phi', 'Philadelphia', 'Eagles', 'PHI', '#004c54', '#a5acaf', '#68ccc7'],
  ['dal', 'Dallas', 'Cowboys', 'DAL', '#003594', '#869397', '#a5c5f8'],
  ['ne', 'New England', 'Patriots', 'NE', '#002244', '#C60C30', '#6B7F93', ''],
  ['nyj', 'New York', 'Jets', 'NYJ', '#125740', '#FFFFFF', '#769E90', ''],
  ['hou', 'Houston', 'Texans', 'HOU', '#03202F', '#A71930', '#6D7E86', ''],
  ['ten', 'Tennessee', 'Titans', 'TEN', '#0C2340', '#4B92DB', '#727F90', ''],
  ['ind', 'Indianapolis', 'Colts', 'IND', '#002C5F', '#A2AAAD', '#6B85A2', ''],
  ['jax', 'Jacksonville', 'Jaguars', 'JAX', '#006778', '#D7A22A', '#6BA7B1', ''],
  ['lv', 'Las Vegas', 'Raiders', 'LV', '#151515', '#A5ACAF', '#777777', ''],
  ['lac', 'Los Angeles', 'Chargers', 'LAC', '#0080C6', '#FFC20E', '#6BB5DE', ''],
  ['nyg', 'New York', 'Giants', 'NYG', '#0B2265', '#A71930', '#717FA6', ''],
  ['wsh', 'Washington', 'Commanders', 'WSH', '#5A1414', '#FFB612', '#9F7777', ''],
  ['min', 'Minnesota', 'Vikings', 'MIN', '#4F2683', '#FFC62F', '#9981B7', ''],
  ['chi', 'Chicago', 'Bears', 'CHI', '#0B162A', '#C83803', '#717883', ''],
  ['no', 'New Orleans', 'Saints', 'NO', '#101820', '#D3BC8D', '#74797E', ''],
  ['atl', 'Atlanta', 'Falcons', 'ATL', '#A71930', '#000000', '#CC7A87', ''],
  ['tb', 'Tampa Bay', 'Buccaneers', 'TB', '#D50A0A', '#FF7900', '#E77171', ''],
  ['car', 'Carolina', 'Panthers', 'CAR', '#0085CA', '#BFC0BF', '#6BB8E0', ''],
  ['sf', 'San Francisco', '49ers', 'SF', '#AA0000', '#B3995D', '#CE6B6B', ''],
  ['sea', 'Seattle', 'Seahawks', 'SEA', '#002244', '#69BE28', '#6B7F93', ''],
  ['lar', 'Los Angeles', 'Rams', 'LAR', '#003594', '#FFA300', '#6B8AC1', ''],
  ['ari', 'Arizona', 'Cardinals', 'ARI', '#97233F', '#FFB612', '#C37F90', ''],
]

const collegeFootball: readonly TeamRow[] = [
  ['osu', 'Ohio State', 'Buckeyes', 'OSU', '#bb0000', '#666666', '#fc676d', '194'],
  ['mich', 'Michigan', 'Wolverines', 'MICH', '#00274c', '#ffcb05', '#ffdb42', '130'],
  ['uga', 'Georgia', 'Bulldogs', 'UGA', '#ba0c2f', '#000000', '#ff6879', '61'],
  ['bama', 'Alabama', 'Crimson Tide', 'BAMA', '#9e1b32', '#828a8f', '#f98595', '333'],
  ['texas', 'Texas', 'Longhorns', 'TEX', '#bf5700', '#333f48', '#f99a51', '251'],
  ['psu', 'Penn State', 'Nittany Lions', 'PSU', '#041e42', '#ffffff', '#b2ceff', '213'],
  ['oreg', 'Oregon', 'Ducks', 'ORE', '#154733', '#fee123', '#f7e257', '2483'],
  ['nd', 'Notre Dame', 'Fighting Irish', 'ND', '#0c2340', '#c99700', '#f7cb64', '87'],
  ['tenn', 'Tennessee', 'Volunteers', 'TENN', '#ff8200', '#58595b', '#ffaf63', '2633'],
  ['lsu', 'LSU', 'Tigers', 'LSU', '#461d7c', '#fdd023', '#d6aeff', '99'],
  ['usc', 'USC', 'Trojans', 'USC', '#990000', '#ffcc00', '#ffb844', '30'],
  ['clem', 'Clemson', 'Tigers', 'CLEM', '#f56600', '#522d80', '#ff9c58', '228'],
]

const nba: readonly TeamRow[] = [
  ['bos', 'Boston', 'Celtics', 'BOS', '#007a33', '#ba9653', '#4dc883'],
  ['cle', 'Cleveland', 'Cavaliers', 'CLE', '#860038', '#041e42', '#ffb81c'],
  ['chi', 'Chicago', 'Bulls', 'CHI', '#ce1141', '#000000', '#fa6d84'],
  ['nyk', 'New York', 'Knicks', 'NYK', '#006bb6', '#f58426', '#ff9e55', 'ny'],
  ['lal', 'Los Angeles', 'Lakers', 'LAL', '#552583', '#fdb927', '#ffd569'],
  ['gsw', 'Golden State', 'Warriors', 'GSW', '#1d428a', '#ffc72c', '#ffd745', 'gs'],
  ['mil', 'Milwaukee', 'Bucks', 'MIL', '#00471b', '#eee1c6', '#9ad8a5'],
  ['phx', 'Phoenix', 'Suns', 'PHX', '#1d1160', '#e56020', '#ff935a'],
  ['den', 'Denver', 'Nuggets', 'DEN', '#0e2240', '#fec524', '#ffd565'],
  ['dal', 'Dallas', 'Mavericks', 'DAL', '#00538c', '#002b5e', '#79baff'],
  ['mia', 'Miami', 'Heat', 'MIA', '#98002e', '#f9a01b', '#ff8b9d'],
  ['phi', 'Philadelphia', '76ers', 'PHI', '#006bb6', '#ed174c', '#72bcff'],
  ['atl', 'Atlanta', 'Hawks', 'ATL', '#E03A3E', '#FDC926', '#ED8D8F', ''],
  ['bkn', 'Brooklyn', 'Nets', 'BKN', '#171717', '#FFFFFF', '#787878', ''],
  ['cha', 'Charlotte', 'Hornets', 'CHA', '#1D1160', '#00788C', '#7C75A3', ''],
  ['det', 'Detroit', 'Pistons', 'DET', '#C8102E', '#1D42BA', '#DF7486', ''],
  ['hou', 'Houston', 'Rockets', 'HOU', '#CE1141', '#151515', '#E37591', ''],
  ['ind', 'Indiana', 'Pacers', 'IND', '#002D62', '#FDBB30', '#6B85A4', ''],
  ['lac', 'Los Angeles', 'Clippers', 'LAC', '#1D428A', '#C8102E', '#7C91BB', ''],
  ['mem', 'Memphis', 'Grizzlies', 'MEM', '#5D76A9', '#12173F', '#A1B0CD', ''],
  ['min', 'Minnesota', 'Timberwolves', 'MIN', '#0C2340', '#78BE20', '#727F90', ''],
  ['nop', 'New Orleans', 'Pelicans', 'NOP', '#0C2340', '#C8102E', '#727F90', ''],
  ['okc', 'Oklahoma City', 'Thunder', 'OKC', '#007AC1', '#EF3B24', '#6BB2DB', ''],
  ['orl', 'Orlando', 'Magic', 'ORL', '#0077C0', '#C4CED4', '#6BB0DA', ''],
  ['por', 'Portland', 'Trail Blazers', 'POR', '#E03A3E', '#151515', '#ED8D8F', ''],
  ['sac', 'Sacramento', 'Kings', 'SAC', '#5A2D81', '#63727A', '#9F85B6', ''],
  ['sas', 'San Antonio', 'Spurs', 'SAS', '#101820', '#C4CED4', '#74797E', ''],
  ['tor', 'Toronto', 'Raptors', 'TOR', '#CE1141', '#A1A1A4', '#E37591', ''],
  ['uta', 'Utah', 'Jazz', 'UTA', '#4F2683', '#6CACE4', '#9981B7', ''],
  ['was', 'Washington', 'Wizards', 'WAS', '#002B5C', '#E31837', '#6B84A0', ''],
]

const collegeBasketball: readonly TeamRow[] = [
  collegeFootball[0],
  collegeFootball[1],
  ['duke', 'Duke', 'Blue Devils', 'DUKE', '#003087', '#ffffff', '#8dabff', '150'],
  ['unc', 'North Carolina', 'Tar Heels', 'UNC', '#7bafd4', '#13294b', '#a7d9fc', '153'],
  ['ku', 'Kansas', 'Jayhawks', 'KU', '#0051ba', '#e8000d', '#7eb5ff', '2305'],
  ['uk', 'Kentucky', 'Wildcats', 'UK', '#0033a0', '#ffffff', '#8faeff', '96'],
  ['pur', 'Purdue', 'Boilermakers', 'PUR', '#8e6f3e', '#000000', '#ddc793', '2509'],
  ['ind', 'Indiana', 'Hoosiers', 'IND', '#990000', '#eeedeb', '#ff8f94', '84'],
  ['uconn', 'UConn', 'Huskies', 'UCONN', '#000e2f', '#e4002b', '#a6b8ee', '41'],
  ['gonz', 'Gonzaga', 'Bulldogs', 'GONZ', '#002967', '#c8102e', '#9cb8f2', '2250'],
  ['msu', 'Michigan State', 'Spartans', 'MSU', '#18453b', '#ffffff', '#8dcaba', '127'],
  ['ill', 'Illinois', 'Fighting Illini', 'ILL', '#e84a27', '#13294b', '#ff917b', '356'],
]

const alternateArtwork = new Set([
  'nba-phi', 'nfl-dal', 'nfl-den', 'nfl-gb', 'ncaa-127', 'ncaa-130', 'ncaa-150',
  'ncaa-153', 'ncaa-194', 'ncaa-213', 'ncaa-2250', 'ncaa-228', 'ncaa-2305',
  'ncaa-2483', 'ncaa-251', 'ncaa-2633', 'ncaa-333', 'ncaa-356', 'ncaa-84',
  'ncaa-87', 'ncaa-96', 'ncaa-99',
])
const artworkRoot = '/sports-teams/'

function channels(hex: string) {
  return [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16))
}

function textOn(background: string) {
  const [r, g, b] = channels(background).map(channel => {
    const intensity = channel / 255
    return intensity <= .04045 ? intensity / 12.92 : ((intensity + .055) / 1.055) ** 2.4
  })
  const luminance = .2126 * r + .7152 * g + .0722 * b
  return luminance > .179 ? '#000000' : '#ffffff'
}

function darken(color: string) {
  return '#' + channels(color).map(channel => Math.round(channel * .18 + 8).toString(16).padStart(2, '0')).join('')
}

function buildTeams(league: League, prefix: string, rows: readonly TeamRow[]): TeamBrand[] {
  return rows.map(([slug, city, name, code, primary, secondary, accent, artwork = slug]) => {
    const id = prefix + '-' + slug
    const pro = league === 'NBA' || league === 'NFL'
    const artworkId = pro ? prefix + '-' + artwork : 'ncaa-' + artwork
    const bundled = artwork ? artworkRoot + artworkId + '.png' : undefined
    return {
      id, league, city, name, code, primary, secondary, accent,
      fullName: city + ' ' + name,
      text: textOn(primary),
      color: accent,
      logo: pro ? '/api/team-logo/' + id + '.png' : bundled!,
      bundledLogo: pro ? bundled : undefined,
      alternateLogo: !pro && alternateArtwork.has(artworkId) ? artworkRoot + artworkId + '-dark.png' : undefined,
    }
  })
}

export const TEAMS: readonly TeamBrand[] = [
  ...buildTeams('NFL', 'nfl', nfl),
  ...buildTeams('NCAA Football', 'ncaaf', collegeFootball),
  ...buildTeams('NBA', 'nba', nba),
  ...buildTeams('NCAA Basketball', 'ncaam', collegeBasketball),
]

const byId = new Map(TEAMS.map(brand => [brand.id, brand]))
// BALLDONTLIE /teams identifiers in provider order. NBA historical teams are excluded.
const nbaIds = 'atl bos bkn cha chi cle dal den det gsw hou ind lac lal mem mia mil min nop nyk okc orl phi phx por sac sas tor uta was'.split(' ')
const nflIds = 'ne - buf nyj mia bal pit cle cin hou ten ind jax kc den lv lac phi dal nyg wsh gb min chi det no atl tb car sf sea lar ari'.split(' ')
const providerCodeAliases: Record<'NBA' | 'NFL', Record<string, string>> = {
  NBA: { BRK: 'bkn', GS: 'gsw', NY: 'nyk', NO: 'nop', SA: 'sas', UT: 'uta', PHO: 'phx' },
  NFL: { JAC: 'jax', KAN: 'kc', GNB: 'gb', NWE: 'ne', NOR: 'no', SFO: 'sf', TAM: 'tb', WAS: 'wsh' },
}

export function providerTeam(league: 'NBA' | 'NFL', providerId: unknown, abbreviation: string): TeamBrand | undefined {
  const prefix = league.toLowerCase()
  const catalog = league === 'NBA' ? nbaIds : nflIds
  if (typeof providerId === 'number' && Number.isSafeInteger(providerId)) {
    const known = byId.get(prefix + '-' + catalog[providerId - 1])
    return known
  }
  const code = abbreviation.toUpperCase()
  return byId.get(prefix + '-' + (providerCodeAliases[league][code] ?? code.toLowerCase()))
}

export function abbreviationArtwork({ code, primary, text }: Pick<TeamBrand, 'code' | 'primary' | 'text'>) {
  const safeCode = code.replace(/[^a-z0-9]/gi, '').slice(0, 6)
  const color = (value: string, fallback: string) => /^#[a-f0-9]{6}$/i.test(value) ? value : fallback
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">' +
    '<rect x="3" y="3" width="90" height="90" rx="18" fill="' + color(primary, '#26375b') + '"/>' +
    '<text x="48" y="56" text-anchor="middle" dominant-baseline="middle" fill="' + color(text, '#ffffff') +
    '" font-family="sans-serif" font-size="' + (safeCode.length > 3 ? 20 : 27) + '" font-weight="bold">' + safeCode + '</text></svg>'
}

export function abbreviationLogo(team: Pick<TeamBrand, 'code' | 'primary' | 'text'>) {
  return 'data:image/svg+xml,' + encodeURIComponent(abbreviationArtwork(team))
}

export const defaultFavoriteTeams = ['nfl-cle', 'ncaaf-osu', 'ncaam-osu', 'nba-cle'] as const

export function isTeamId(value: unknown): value is string {
  return typeof value === 'string' && byId.has(value)
}

export function isSportsThemeChoice(value: unknown): value is string {
  return value === 'auto' || value === 'neutral' || isTeamId(value)
}

export function team(id: string): TeamBrand {
  const brand = byId.get(id)
  if (!brand) throw new Error('Unknown team: ' + id)
  return brand
}

const neutral: SportsTheme = {
  name: 'Neutral', background: '#101b28', primary: '#243a52', secondary: '#526e87',
  accent: '#a8dafa', text: '#ffffff', team: null, source: 'neutral',
}

function teamTheme(brand: TeamBrand, source: SportsTheme['source']): SportsTheme {
  return {
    name: brand.fullName,
    background: darken(brand.primary),
    primary: brand.primary,
    secondary: brand.secondary,
    accent: brand.accent,
    text: textOn(darken(brand.primary)),
    team: brand,
    source,
  }
}

export function resolveTheme(
  game: { away: TeamBrand; home: TeamBrand } | null | undefined,
  settings: Pick<Settings, 'favoriteTeams' | 'sportsThemes'>,
  screen: Screen,
): SportsTheme {
  const preference = settings.sportsThemes[screen]
  if (preference === 'neutral') return { ...neutral, source: 'custom' }
  const preferredTeam = byId.get(preference)
  if (preferredTeam) return teamTheme(preferredTeam, 'custom')
  if (!game) return neutral
  if (settings.favoriteTeams.includes(game.home.id)) return teamTheme(game.home, 'favorite')
  if (settings.favoriteTeams.includes(game.away.id)) return teamTheme(game.away, 'favorite')
  return teamTheme(game.home, 'home')
}
