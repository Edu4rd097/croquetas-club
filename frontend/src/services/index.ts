import { api, relativeUrl } from "@/lib/api";
import type {
  AdminDashboard,
  AdminReport,
  AdminUser,
  AdminVerification,
  Allocation,
  AnimalCard,
  AnimalDetail,
  AnimalPhoto,
  AnimalTransparency,
  AuditLogEntry,
  Checkout,
  Comment,
  CursorPage,
  Disbursement,
  Donation,
  DonationConfig,
  Expense,
  FeederDashboard,
  FoodLog,
  Interval,
  LedgerAudit,
  MapAnimal,
  Me,
  Movement,
  Notification,
  Page,
  Payment,
  Post,
  Profile,
  PublicStats,
  RecentDonation,
  ReportReason,
  ReportTarget,
  Role,
  SponsorDashboard,
  Subscription,
  Transparency,
  Verification,
} from "@/types/api";

function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "" && v !== false) s.set(k, String(v));
  });
  const str = s.toString();
  return str ? `?${str}` : "";
}

// ------------------------------------------------------------------ público
export const publicApi = {
  stats: () => api<PublicStats>("/stats/", { auth: false }),
  transparency: () => api<Transparency>("/transparency/", { auth: false }),
  movements: (page = 1, entry_type?: string) =>
    api<Page<Movement>>(`/transparency/movements/${qs({ page, entry_type })}`, { auth: false }),
  evidence: (page = 1) => api<Page<Expense>>(`/transparency/evidence/${qs({ page })}`, { auth: false }),
  animalTransparency: (slug: string) => api<AnimalTransparency>(`/transparency/animals/${slug}/`, { auth: false }),
  recentDonations: () => api<RecentDonation[]>("/donations/recent/", { auth: false }),
};

// ------------------------------------------------------------------ animales
export interface AnimalFilters {
  species?: "DOG" | "CAT" | "";
  city?: string;
  q?: string;
  needs_sponsors?: boolean;
  featured?: boolean;
  ordering?: "recent" | "least_sponsored" | "needs_most" | "most_followed" | "";
  page?: number;
  page_size?: number;
}

export const animalsApi = {
  list: (f: AnimalFilters = {}) => api<Page<AnimalCard>>(`/animals/${qs({ ...f })}`),
  get: (slug: string) => api<AnimalDetail>(`/animals/${slug}/`),
  cities: () => api<string[]>("/animals/cities/"),
  map: () => api<MapAnimal[]>("/animals/map/"),
  mine: () => api<AnimalCard[]>("/animals/mine/"),
  follow: (slug: string, on: boolean) =>
    api<{ following: boolean; followers_count: number }>(`/animals/${slug}/follow/`, { method: on ? "POST" : "DELETE" }),
  followers: (slug: string) =>
    api<{ count: number; recent: { id: number; display_name: string }[] }>(`/animals/${slug}/followers/`),
  create: (form: FormData) => api<AnimalDetail>("/animals/", { method: "POST", form }),
  update: (slug: string, form: FormData) => api<AnimalDetail>(`/animals/${slug}/`, { method: "PATCH", form }),
  archive: (slug: string) => api(`/animals/${slug}/`, { method: "DELETE" }),
  addPhoto: (slug: string, form: FormData) => api<AnimalPhoto>(`/animals/${slug}/photos/`, { method: "POST", form }),
  deletePhoto: (slug: string, id: number) => api(`/animals/${slug}/photos/${id}/`, { method: "DELETE" }),
};

// ------------------------------------------------------------------ feed
export const feedApi = {
  page: (opts: { animal?: string; following?: boolean; species?: string; cursor?: string | null } = {}) =>
    api<CursorPage<Post>>(
      opts.cursor ? relativeUrl(opts.cursor)! : `/posts/${qs({ animal: opts.animal, following: opts.following, species: opts.species })}`,
    ),
  create: (form: FormData) => api<Post>("/posts/", { method: "POST", form }),
  remove: (id: number) => api(`/posts/${id}/`, { method: "DELETE" }),
  like: (id: number, on: boolean) =>
    api<{ liked: boolean; likes_count: number }>(`/posts/${id}/like/`, { method: on ? "POST" : "DELETE" }),
  comments: (id: number) => api<Comment[]>(`/posts/${id}/comments/`),
  comment: (id: number, body: string) => api<Comment>(`/posts/${id}/comments/`, { method: "POST", json: { body } }),
  deleteComment: (id: number) => api(`/comments/${id}/`, { method: "DELETE" }),
};

export const reportsApi = {
  create: (target_type: ReportTarget, target_id: number, reason: ReportReason, details = "") =>
    api("/reports/", { method: "POST", json: { target_type, target_id, reason, details } }),
};

// ------------------------------------------------------------------ alimentación
export const foodApi = {
  list: (animal?: string, page = 1) => api<Page<FoodLog>>(`/food-logs/${qs({ animal, page })}`),
  create: (form: FormData) => api<FoodLog>("/food-logs/", { method: "POST", form }),
  expenses: (status?: string, page = 1) => api<Page<Expense>>(`/expenses/${qs({ status, page })}`),
  createExpense: (form: FormData) => api<Expense>("/expenses/", { method: "POST", form }),
  approveExpense: (id: number, notes = "") => api<Expense>(`/expenses/${id}/approve/`, { method: "POST", json: { notes } }),
  rejectExpense: (id: number, notes = "") => api<Expense>(`/expenses/${id}/reject/`, { method: "POST", json: { notes } }),
};

// ------------------------------------------------------------------ donaciones y pagos
export interface DonationInput {
  animal: string | null;
  amount: string;
  interval: Interval | null;
  message?: string;
  anonymous?: boolean;
}

export const donationsApi = {
  config: () => api<DonationConfig>("/donations/config/", { auth: false }),
  start: (input: DonationInput, idempotencyKey: string) =>
    api<Checkout>("/donations/", { method: "POST", json: input, headers: { "Idempotency-Key": idempotencyKey } }),
  mine: (page = 1) => api<Page<Donation>>(`/donations/${qs({ page })}`),
  subscriptions: () => api<Page<Subscription>>("/subscriptions/"),
  cancelSubscription: (id: number) => api<Subscription>(`/subscriptions/${id}/cancel/`, { method: "POST" }),
  payment: (id: number) => api<Payment>(`/payments/${id}/`),
  sandboxComplete: (id: number, outcome: "approve" | "reject", t: string) =>
    api<Payment>(`/payments/sandbox/${id}/complete/`, { method: "POST", json: { outcome, t } }),
};

// ------------------------------------------------------------------ cuenta
export const meApi = {
  get: () => api<Me>("/users/me/"),
  update: (display_name: string) => api<Me>("/users/me/", { method: "PATCH", json: { display_name } }),
  profile: () => api<Profile>("/users/me/profile/"),
  updateProfile: (data: Partial<Profile>) => api<Profile>("/users/me/profile/", { method: "PATCH", json: data }),
  uploadAvatar: (form: FormData) => api<Profile>("/users/me/profile/", { method: "PATCH", form }),
  changePassword: (current_password: string, new_password: string) =>
    api("/users/me/password/", { method: "POST", json: { current_password, new_password } }),
  feederApplication: () => api<Verification | null>("/users/me/feeder-application/"),
  applyFeeder: (data: Omit<Verification, "id" | "status" | "review_notes" | "created_at" | "reviewed_at">) =>
    api<Verification>("/users/me/feeder-application/", { method: "POST", json: data }),
};

export const notificationsApi = {
  list: (page = 1) => api<Page<Notification>>(`/notifications/${qs({ page, page_size: 15 })}`),
  unread: () => api<{ count: number }>("/notifications/unread_count/"),
  read: (id: number) => api<Notification>(`/notifications/${id}/read/`, { method: "POST" }),
  readAll: () => api("/notifications/read_all/", { method: "POST" }),
  pushConfig: () => api<{ enabled: boolean; public_key: string }>("/notifications/push/config/"),
  subscribePush: (sub: PushSubscriptionJSON) =>
    api("/notifications/push/subscription/", { method: "POST", json: { endpoint: sub.endpoint, keys: sub.keys } }),
  unsubscribePush: (sub: PushSubscriptionJSON) =>
    api("/notifications/push/subscription/", { method: "DELETE", json: { endpoint: sub.endpoint, keys: sub.keys } }),
};

// ------------------------------------------------------------------ dashboards
export const dashboardApi = {
  sponsor: () => api<SponsorDashboard>("/dashboard/sponsor/"),
  feeder: () => api<FeederDashboard>("/dashboard/feeder/"),
  admin: () => api<AdminDashboard>("/dashboard/admin/"),
};

// ------------------------------------------------------------------ administración
export const adminApi = {
  verifications: (status = "PENDING") => api<Page<AdminVerification>>(`/admin/verifications/${qs({ status })}`),
  approveVerification: (id: number, notes = "") =>
    api<AdminVerification>(`/admin/verifications/${id}/approve/`, { method: "POST", json: { notes } }),
  rejectVerification: (id: number, notes = "") =>
    api<AdminVerification>(`/admin/verifications/${id}/reject/`, { method: "POST", json: { notes } }),
  users: (q = "", role = "", page = 1) => api<Page<AdminUser>>(`/admin/users/${qs({ q, role, page })}`),
  updateUser: (id: number, data: Partial<Pick<AdminUser, "role" | "feeder_verified" | "is_active">>) =>
    api<AdminUser>(`/admin/users/${id}/`, { method: "PATCH", json: data }),
  reports: (status = "OPEN") => api<Page<AdminReport>>(`/admin/reports/${qs({ status })}`),
  hideReport: (id: number) => api<AdminReport>(`/admin/reports/${id}/hide/`, { method: "POST" }),
  dismissReport: (id: number) => api<AdminReport>(`/admin/reports/${id}/dismiss/`, { method: "POST" }),
  restore: (target_type: ReportTarget, target_id: number) =>
    api("/admin/reports/restore/", { method: "POST", json: { target_type, target_id } }),
  allocations: () => api<Page<Allocation>>("/admin/allocations/"),
  allocate: (animal: string, amount: string, memo: string) =>
    api<Allocation>("/admin/allocations/", { method: "POST", json: { animal, amount, memo } }),
  disbursements: () => api<Page<Disbursement>>("/admin/disbursements/"),
  disburse: (data: { animal: string; amount: string; method: string; reference: string; memo: string }) =>
    api<Disbursement>("/admin/disbursements/", { method: "POST", json: data }),
  ledgerAudit: () => api<LedgerAudit>("/admin/ledger-audit/"),
  auditLogs: (page = 1, action = "") => api<Page<AuditLogEntry>>(`/admin/audit-logs/${qs({ page, action })}`),
};

export type { Role };
