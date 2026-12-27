export type Me = {
  id: number
  username: string
  display_name: string
  avatar: string
  is_admin: boolean
  detect_together?: boolean
}
export type FactorChange = { id: number; factor: number; valid_from: string }
export type ElevationChange = { counts_elevation: boolean; valid_from: string }
export type Category = {
  id: number
  name: string
  factor: number // der heute gültige Faktor (Backend berechnet)
  base_factor: number
  color: string
  icon: string
  default_km: number
  is_active: boolean
  strava_sport_types: string[]
  /** Höhenmeter count as km (100 hm = 1 km); dated like factors, never retroactive.
   * counts_elevation includes a planned change (admin switch state). */
  counts_elevation?: boolean
  base_counts_elevation?: boolean
  elevation_changes?: ElevationChange[]
  pending_changes: FactorChange[]
  history: FactorChange[]
}
export type Milestone = { km: number; label: string; icon: string }
export type Season = {
  id: number
  year: number
  goal_km: number
  milestones: Milestone[]
  start_date: string | null
  end_date: string | null
}
export type Activity = {
  id: number
  category_id: number
  date: string
  distance_km: number
  duration_min: number | null
  start_time: string | null
  elevation_m: number | null
  note: string | null
  scaled_km: number
  edited: boolean
  source: string
  strava_url: string | null
  together?: TogetherInfo | null
}
export type TogetherPartner = { user_id: number; display_name: string; avatar: string }
/** Together-Badge einer Aktivität; `pending` nur in der eigenen Liste. */
export type TogetherInfo = {
  session_id: number
  participant_id: number
  status: 'confirmed' | 'suggested' | 'declined'
  partners: TogetherPartner[]
  pending?: TogetherPartner[]
  km_together: number
}
export type PartnerActivityBrief = {
  category_id: number
  category_name: string
  date: string
  duration_min: number | null
  distance_km: number
}
/** Offener Vorschlag (`my_activity` gesetzt) oder Tag ohne eigene Aktivität. */
export type Suggestion = {
  participant_id: number
  session_id: number
  source: 'auto' | 'manual'
  partners: TogetherPartner[]
  km_together: number
  share: number | null
  my_activity: Activity | null
  partner_activity: PartnerActivityBrief | null
  candidates: Activity[]
}
export type PartnerStat = TogetherPartner & { sessions: number; km_together: number }
export type ActivityInput = {
  category_id: number
  date: string
  distance_km: number
  duration_min?: number | null
  elevation_m?: number | null
  note?: string | null
  start_time?: string | null
  partner_ids?: number[]
}
export type CategoryShare = {
  category_id: number
  name: string
  color: string
  icon: string
  scaled_km: number
  real_km: number
}
export type Segment = { date: string; category_id: number; color: string; scaled_km: number }
export type Auszeichnung = { emoji: string; title: string; description: string }
export type MonthElevation = { month: string; meters: number }
export type ComparisonUser = {
  user_id: number
  display_name: string
  avatar: string
  rank: number
  total_scaled_km: number
  total_real_km: number
  total_elevation_m: number
  km_factor: number
  by_category: CategoryShare[]
  segments: Segment[]
  cumulative: { date: string; scaled_km: number; real_km: number; elevation_m: number }[]
  elevation_by_month: MonthElevation[]
  emojis?: string[]
  auszeichnungen?: Auszeichnung[]
}
export type Comparison = {
  year: number
  goal_km: number
  milestones: Milestone[]
  users: ComparisonUser[]
  start_date: string | null
  phase: string
  /** Shown month ('YYYY-MM') or null for the whole season. */
  month: string | null
  /** Month axis of the season from the challenge start, 'YYYY-MM' each; drives the month stepper and the Höhenmeter colours. */
  months: string[]
}
export type SeenEntry = { user_id: number; scaled_km: number; rank: number }
export type LastSeen = { seen_at: string; entries: SeenEntry[] }
export type WarmupWinner = {
  user_id: number
  display_name: string
  avatar: string
  km: number
}
export type WarmupAchievement = {
  key: string
  title: string
  icon: string
  winners: WarmupWinner[]
}
export type WarmupOut = {
  final: boolean
  start_date: string | null
  achievements: WarmupAchievement[]
}
export type StravaBackfill = {
  state: 'idle' | 'running' | 'done' | 'error'
  total: number
  done: number
}
export type StravaStatus = {
  enabled: boolean
  connected: boolean
  consent?: boolean
  athlete_id?: number | null
  backfill?: StravaBackfill
}
export type AdminUser = {
  id: number
  username: string
  display_name: string
  avatar: string
  is_admin: boolean
  is_active: boolean
  km_factor: number
  created_at: string
}
export type AddOn = {
  id: number
  key: string
  label: string
  description: string
  enabled: boolean
  active_from: string | null
  active_until: string | null
  active: boolean
}
export type AchievementPart = { label: string; current_km: number; target_km: number }
export type Achievement = {
  key: string
  title: string
  description: string
  icon: string
  achieved: boolean
  progress: number
  parts: AchievementPart[]
  hidden: boolean
  tier: 'bronze' | 'silber' | 'gold' | null
  discipline: string | null
  unlocked_at: string | null
  emoji: string | null
  showcased: boolean | null
  claimed_by: string | null
  timer_hours?: number | null
  timer_running?: boolean | null
  /** Ladder group (MM-Club, time per category); stages of one ladder share it. */
  ladder?: string | null
  ladder_title?: string | null
  /** Stage pill, e.g. "5k" or "100 h". */
  stage?: string | null
  /** Unit of parts: "MM" | "h" | "Leute" | "Einheiten". */
  unit?: string | null
  /** Counter pill on unlocked achievements, e.g. "×3" or "Rekord: 12 Leute". */
  counter?: string | null
}
export type HiddenUnlock = {
  user_id: number
  display_name: string
  avatar: string
  unlocked_at: string
}
export type HiddenAchievementAdmin = {
  key: string
  title: string
  description: string
  emoji: string | null
  unlocks: HiddenUnlock[]
}
export type Invite = {
  id: number
  token: string
  url: string
  display_name: string | null
  is_admin: boolean
  expires_at: string
  used_at: string | null
}
export type InvitePublic = {
  valid: boolean
  display_name?: string | null
  expired?: boolean
  used?: boolean
}
export type ResetLink = {
  token: string
  url: string
  expires_at: string
}

export type BetParticipant = {
  user_id: number
  display_name: string
  avatar: string
  role: string
  stake: number
  payout: number | null
  choice: { tipp_user_id?: number }
}
export type BetParams = {
  opponent_id?: number
  vorsprung_km?: number
  factor_creator?: number
  factor_opponent?: number
  target_km?: number
  streak_days?: number
  side?: 'ueber' | 'unter'
  month?: string
}
export type Bet = {
  id: number
  type: 'duell' | 'monats_tipp' | 'ziel' | 'streak' | 'ueber_unter'
  creator_id: number
  title: string
  stake: number
  period_start: string
  period_end: string
  status: 'offen' | 'laufend' | 'entschieden' | 'abgelehnt' | 'abgebrochen'
  jackpot: number
  created_at: string
  resolved_at: string | null
  params: BetParams
  result: {
    winner_ids?: number[]
    david?: boolean
    creator_value?: number
    opponent_value?: number
    ist?: number
    erreicht?: boolean
    gruppen_km?: number
    gewonnen?: string
    monats_sieger?: number[]
    pot?: number
    grund?: string
  }
  participants: BetParticipant[]
  standing: {
    creator_km?: number
    opponent_km?: number
    km?: number
    streak?: number
    gruppen_km?: number
    fuehrender_user_id?: number | null
  }
  my_role: string | null
}
export type BetCreateInput = {
  type: Bet['type']
  title: string
  stake: number
  period_start: string
  period_end: string
  params: BetParams
}
export type PointTransaction = {
  amount: number
  reason: string
  bet_id: number | null
  created_at: string
}
export type PointsInfo = { balance: number; transactions: PointTransaction[] }
export type PointsRankingEntry = {
  user_id: number
  display_name: string
  avatar: string
  balance: number
  rank: number
}
export type BetAchievement = {
  key: string
  title: string
  description: string
  icon: string
  achieved: boolean
  progress: number
}
export type FeedReaction = { emoji: string; count: number; mine: boolean; users: string[] }
export type FeedEvent = {
  id: number
  type:
    | 'activity'
    | 'rank_change'
    | 'achievement'
    | 'milestone'
    | 'recap_week'
    | 'recap_month'
    | 'challenge_start'
    | 'challenge_qualified'
    | 'challenge_end'
    | 'challenge_sieger'
    | 'together'
    | 'wrap_release'
  user_id: number | null
  display_name: string | null
  avatar: string | null
  created_at: string
  payload: {
    category?: { name: string; icon: string; color: string }
    distance_km?: number
    mm?: number
    titel?: string | null
    datum?: string
    name?: string
    ueberholt_name?: string
    ueberholte?: { user_id: number; name: string }[]
    alter_rang?: number
    neuer_rang?: number
    description?: string
    strava_url?: string | null
    key?: string
    title?: string
    emoji?: string | null
    km?: number
    label?: string
    icon?: string
    period?: string
    von?: string
    bis?: string
    total_mm?: number
    per_user?: { user_id: number; name: string; mm: number }[]
    ueberholungen?: {
      name: string
      ueberholt_name?: string
      ueberholte?: { user_id: number; name: string }[]
      alter_rang?: number
      neuer_rang: number
    }[]
    achievements?: { user_id: number | null; title?: string; emoji?: string | null; label?: string }[]
    challenge_id?: number
    prize?: string | null
    gewinner_ids?: number[]
    gewinner_namen?: string[]
    gewinner_gruppen?: string[]
    group_id?: number | null
    group_name?: string
    gruppe?: string | null
    group_count?: number | null
    session_id?: number
    participants?: { user_id: number; display_name: string }[]
    km_together?: number
    share?: number | null
  }
  reactions: FeedReaction[]
}
export type FeedPage = { events: FeedEvent[]; next_before: number | null }

export type ChallengeStanding = {
  user_id: number
  display_name: string
  avatar: string
  value: number
  rank: number
  geschafft: boolean
  nicht_mehr_schaffbar: boolean
}
export type ChallengeGroup = {
  id: number
  name: string
  /** Team colour (hex from TEAM_FARBEN); missing only in old fixtures. */
  color?: string
  size: number
  sum: number
  value: number // per head
  rank: number
  geschafft: boolean
  members: ChallengeStanding[]
}
export type ChallengeGroupInput = { id: number; name: string; member_ids: number[] }
export type SeedingEntry = { user_id: number; display_name: string; avatar: string; value: number }
export type SiegerWahl = { user_id: number } | { group_id: number }
export type Challenge = {
  id: number
  title: string
  description: string
  prize: string | null
  creator_id: number
  mode: 'ziel' | 'rangliste'
  target: number | null
  top_n: number
  metric: 'mm' | 'streak' | 'anzahl'
  category_ids: number[]
  streak_min_mm: number
  join_mode: 'auto' | 'opt_in'
  period_start: string
  period_end: string
  status: 'geplant' | 'laufend' | 'beendet' | 'abgebrochen'
  vorlaeufig: boolean
  bin_dabei: boolean
  kann_beitreten: boolean
  standings: ChallengeStanding[]
  mein_stand: ChallengeStanding | null
  gewinner_ids: number[]
  sieger_id: number | null
  kann_sieger_setzen: boolean
  team_mode: boolean
  group_count: number | null
  seeding_days: number
  groups_drawn: boolean
  groups: ChallengeGroup[]
  unassigned: ChallengeStanding[]
  meine_gruppe_id: number | null
  sieger_group_id: number | null
  /** Name/colour of a group, also after the start (admins for now). */
  kann_gruppen_umbenennen?: boolean
  kann_gruppen_bearbeiten: boolean
  created_at: string
  resolved_at: string | null
}
export type ChallengeInput = {
  title: string
  description?: string
  prize?: string | null
  mode: Challenge['mode']
  target?: number | null
  top_n?: number
  metric: Challenge['metric']
  category_ids?: number[]
  streak_min_mm?: number
  join_mode: Challenge['join_mode']
  period_start: string
  period_end: string
  team_mode?: boolean
  group_count?: number | null
  seeding_days?: number
}

/** A date the group counts down to. `days_left` is 0 on the day, negative after. */
export type EventSignup = { user_id: number; display_name: string; avatar: string }
export type AppEvent = {
  id: number
  title: string
  event_date: string
  url: string | null
  visible_from: string | null
  team_name: string | null
  discount_code: string | null
  days_left: number
  /** Active members who say they signed up, in sign-up order. */
  signups: EventSignup[]
  /** Whether the logged-in member is among them. */
  signed_up: boolean
}
export type AppEventInput = {
  title: string
  event_date: string
  url?: string | null
  visible_from?: string | null
  team_name?: string | null
  discount_code?: string | null
}
export type WrapLongest = {
  category: string
  date: string
  km: number | null
  minutes: number | null
}
/** Season recap ("Rückblick"): only a person's own, only positive numbers. */
export type Wrap = {
  year: number
  label: string
  total_mm: number
  total_km: number
  total_elevation_m: number
  activity_count: number
  active_days: number
  best_week: { start: string; mm: number } | null
  longest_distance: WrapLongest | null
  longest_duration: WrapLongest | null
  categories: { name: string; color: string; mm: number }[]
  achievements_count: number
  achievement_emojis: string[]
  milestones: { km: number; label: string }[]
  challenges: { title: string; period_end: string; won: boolean }[]
}

/** Fehler mit HTTP-Status, damit Aufrufer 401 (Session weg) von Netz-/Serverfehlern trennen können. */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, {
    headers: init?.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!r.ok) {
    const detail = (await r.json().catch(() => null))?.detail
    throw new ApiError(r.status, typeof detail === 'string' ? detail : `Fehler ${r.status}`)
  }
  return r.status === 204 ? (undefined as T) : r.json()
}

const post = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) })
const patch = (body: unknown) => ({ method: 'PATCH', body: JSON.stringify(body) })

export const api = {
  login: (username: string, password: string) =>
    request<Me>('/api/auth/login', post({ username, password })),
  logout: () => request<unknown>('/api/auth/logout', { method: 'POST' }),
  me: () => request<Me>('/api/auth/me'),
  categories: () => request<Category[]>('/api/categories'),
  createCategory: (b: {
    name: string
    factor: number
    color: string
    icon: string
    default_km: number
    strava_sport_types: string[]
  }) => request<Category>('/api/categories', post(b)),
  patchCategory: (
    id: number,
    b: Partial<
      Omit<
        Category,
        'id' | 'base_factor' | 'base_counts_elevation' | 'elevation_changes' | 'pending_changes' | 'history'
      >
    >,
  ) => request<Category>(`/api/categories/${id}`, patch(b)),
  createFactorChange: (categoryId: number, b: { factor: number; valid_from: string }) =>
    request<FactorChange>(`/api/categories/${categoryId}/factor-changes`, post(b)),
  deleteFactorChange: (categoryId: number, changeId: number) =>
    request<void>(`/api/categories/${categoryId}/factor-changes/${changeId}`, {
      method: 'DELETE',
    }),
  seasons: () => request<Season[]>('/api/seasons'),
  createSeason: (b: { year: number; goal_km: number; milestones?: Milestone[] }) =>
    request<Season>('/api/seasons', post(b)),
  patchSeason: (
    id: number,
    b: {
      goal_km?: number
      milestones?: Milestone[]
      start_date?: string | null
      end_date?: string | null
    },
  ) => request<Season>(`/api/seasons/${id}`, patch(b)),
  activities: (year: number) => request<Activity[]>(`/api/activities?year=${year}`),
  createActivity: (b: ActivityInput) => request<Activity>('/api/activities', post(b)),
  patchActivity: (id: number, b: Partial<ActivityInput>) =>
    request<Activity>(`/api/activities/${id}`, patch(b)),
  deleteActivity: (id: number) => request<void>(`/api/activities/${id}`, { method: 'DELETE' }),
  createUser: (b: { username: string; password: string; display_name: string; avatar?: string }) =>
    request<Me>('/api/users', post(b)),
  patchMe: (b: {
    username?: string
    display_name?: string
    avatar?: string
    password?: string
    detect_together?: boolean
  }) =>
    request<Me>('/api/users/me', patch(b)),
  listUsers: () => request<AdminUser[]>('/api/users'),
  userActivities: (userId: number, year: number) =>
    request<Activity[]>(`/api/users/${userId}/activities?year=${year}`),
  patchUser: (id: number, b: { is_active?: boolean; km_factor?: number }) =>
    request<AdminUser>(`/api/users/${id}`, patch(b)),
  deleteUser: (id: number) => request<void>(`/api/users/${id}`, { method: 'DELETE' }),
  createResetLink: (userId: number) =>
    request<ResetLink>(`/api/users/${userId}/reset-link`, { method: 'POST' }),
  resetPassword: (token: string, password: string) =>
    request<Me>('/api/auth/reset-password', post({ token, password })),
  addons: () => request<AddOn[]>('/api/addons'),
  createAddon: (b: {
    key: string
    label: string
    description?: string
    enabled?: boolean
    active_from?: string | null
    active_until?: string | null
  }) => request<AddOn>('/api/addons', post(b)),
  patchAddon: (
    id: number,
    b: Partial<{
      label: string
      description: string
      enabled: boolean
      active_from: string | null
      active_until: string | null
    }>,
  ) => request<AddOn>(`/api/addons/${id}`, patch(b)),
  deleteAddon: (id: number) => request<void>(`/api/addons/${id}`, { method: 'DELETE' }),
  achievements: () => request<Achievement[]>('/api/achievements'),
  patchAchievement: (key: string, showcased: boolean) =>
    request<{ key: string; showcased: boolean }>(`/api/achievements/${key}`, patch({ showcased })),
  userAchievements: (userId: number) =>
    request<Achievement[]>(`/api/achievements/user/${userId}`),
  hiddenAchievementsAdmin: () =>
    request<HiddenAchievementAdmin[]>('/api/achievements/hidden'),
  comparison: (year: number, month?: string) =>
    request<Comparison>(`/api/comparison/${year}${month ? `?month=${month}` : ''}`),
  lastSeenComparison: (year: number) =>
    request<LastSeen | null>(`/api/comparison/${year}/last-seen`),
  markComparisonSeen: (year: number) =>
    request<LastSeen>(`/api/comparison/${year}/seen`, { method: 'POST' }),
  comparisonWarmup: (year: number) =>
    request<Comparison>(`/api/comparison/${year}?phase=warmup`),
  warmupAchievements: () => request<WarmupOut>('/api/achievements/warmup'),
  stravaStatus: () => request<StravaStatus>('/api/strava/status'),
  consentStrava: () => request<void>('/api/strava/consent', { method: 'POST' }),
  disconnectStrava: () => request<void>('/api/strava/disconnect', { method: 'DELETE' }),
  createInvite: (b: { display_name?: string | null; is_admin?: boolean }) =>
    request<Invite>('/api/invites', post(b)),
  listInvites: () => request<Invite[]>('/api/invites'),
  deleteInvite: (id: number) => request<void>(`/api/invites/${id}`, { method: 'DELETE' }),
  getInvite: (token: string) => request<InvitePublic>(`/api/invites/${token}`),
  acceptInvite: (
    token: string,
    b: { username: string; password: string; display_name: string; avatar: string },
  ) => request<Me>(`/api/invites/${token}/accept`, post(b)),
  bets: () => request<Bet[]>('/api/bets'),
  createBet: (b: BetCreateInput) => request<Bet>('/api/bets', post(b)),
  respondBet: (
    id: number,
    b: { action: string; stake?: number; choice?: { tipp_user_id?: number } },
  ) => request<Bet>(`/api/bets/${id}/respond`, post(b)),
  cancelBet: (id: number) => request<Bet>(`/api/bets/${id}/cancel`, { method: 'POST' }),
  points: () => request<PointsInfo>('/api/points'),
  pointsRanking: () => request<PointsRankingEntry[]>('/api/points/ranking'),
  betAchievements: () => request<BetAchievement[]>('/api/bets/achievements'),
  challenges: () => request<Challenge[]>('/api/challenges'),
  challenge: (id: number) => request<Challenge>(`/api/challenges/${id}`),
  joinChallenge: (id: number) =>
    request<Challenge>(`/api/challenges/${id}/join`, { method: 'POST' }),
  leaveChallenge: (id: number) =>
    request<Challenge>(`/api/challenges/${id}/join`, { method: 'DELETE' }),
  createChallenge: (b: ChallengeInput) => request<Challenge>('/api/challenges', post(b)),
  patchChallenge: (id: number, b: Partial<ChallengeInput>) =>
    request<Challenge>(`/api/challenges/${id}`, patch(b)),
  cancelChallenge: (id: number) =>
    request<void>(`/api/challenges/${id}`, { method: 'DELETE' }),
  setChallengeSieger: (id: number, wahl: SiegerWahl) =>
    request<Challenge>(`/api/challenges/${id}/sieger`, {
      method: 'PUT',
      body: JSON.stringify(wahl),
    }),
  drawChallengeGroups: (id: number) =>
    request<Challenge>(`/api/challenges/${id}/draw`, { method: 'POST' }),
  saveChallengeGroups: (id: number, groups: ChallengeGroupInput[]) =>
    request<Challenge>(`/api/challenges/${id}/groups`, {
      method: 'PUT',
      body: JSON.stringify({ groups }),
    }),
  updateChallengeGroup: (id: number, groupId: number, b: { name?: string; color?: string }) =>
    request<Challenge>(`/api/challenges/${id}/groups/${groupId}`, patch(b)),
  challengeSeeding: (id: number) =>
    request<SeedingEntry[]>(`/api/challenges/${id}/seeding`),
  feed: (year: number, before?: number) =>
    request<FeedPage>(`/api/feed?year=${year}${before ? `&before=${before}` : ''}`),
  toggleFeedReaction: (eventId: number, emoji: string) =>
    request<FeedReaction[]>(`/api/feed/${eventId}/reactions`, post({ emoji })),
  feedUnseen: () => request<{ has_new: boolean }>('/api/feed/unseen'),
  markFeedSeen: () => request<void>('/api/feed/seen', { method: 'POST' }),
  currentEvent: () => request<AppEvent | null>('/api/events/current'),
  events: () => request<AppEvent[]>('/api/events'),
  createEvent: (b: AppEventInput) => request<AppEvent>('/api/events', post(b)),
  patchEvent: (id: number, b: Partial<AppEventInput>) =>
    request<AppEvent>(`/api/events/${id}`, patch(b)),
  deleteEvent: (id: number) => request<void>(`/api/events/${id}`, { method: 'DELETE' }),
  signUpEvent: (id: number) => request<AppEvent>(`/api/events/${id}/signup`, { method: 'PUT' }),
  withdrawEvent: (id: number) =>
    request<AppEvent>(`/api/events/${id}/signup`, { method: 'DELETE' }),
  wrap: (year: number) => request<Wrap>(`/api/wrap/${year}`),
  releaseWrap: () => request<{ released: boolean }>('/api/wrap/release', { method: 'POST' }),
  unreleaseWrap: () => request<{ released: boolean }>('/api/wrap/release', { method: 'DELETE' }),
  togetherSuggestions: () => request<Suggestion[]>('/api/together/suggestions'),
  togetherConfirm: (participantId: number, activityId?: number) =>
    request<void>(
      `/api/together/participants/${participantId}/confirm`,
      post(activityId != null ? { activity_id: activityId } : {}),
    ),
  togetherDecline: (participantId: number) =>
    request<void>(`/api/together/participants/${participantId}/decline`, { method: 'POST' }),
  togetherMembers: () => request<TogetherPartner[]>('/api/together/members'),
  togetherPartners: (userId: number) => request<PartnerStat[]>(`/api/together/partners/${userId}`),
}
