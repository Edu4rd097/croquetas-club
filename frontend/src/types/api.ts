/** Tipos que reflejan las respuestas de la API /api/v1. Los montos llegan como string decimal. */

export type Money = string;
export type Role = "SPONSOR" | "FEEDER" | "ADMIN";
export type Species = "DOG" | "CAT";

export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface CursorPage<T> {
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ApiErrorBody {
  detail?: string;
  errors?: Record<string, string[] | string>;
}

export interface Verification {
  id: number;
  full_name: string;
  phone: string;
  city: string;
  area_description: string;
  motivation: string;
  animals_estimate: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  review_notes: string;
  created_at: string;
  reviewed_at: string | null;
}

export interface Profile {
  bio: string;
  avatar: string | null;
  city: string;
  notify_posts: boolean;
  notify_food_logs: boolean;
  notify_donations: boolean;
  notify_comments: boolean;
  public_supporter: boolean;
}

export interface Me {
  id: number;
  email: string;
  display_name: string;
  role: Role;
  feeder_verified: boolean;
  is_demo: boolean;
  date_joined: string;
  profile: Profile | null;
  feeder_application: Verification | null;
}

export interface AuthResponse {
  access: string;
  user: Me;
}

export interface PublicUser {
  id: number;
  display_name: string;
  role: Role;
  feeder_verified: boolean;
  avatar: string | null;
  is_demo: boolean;
}

export interface AnimalCard {
  id: number;
  slug: string;
  name: string;
  species: Species;
  species_label: string;
  sex: "MALE" | "FEMALE" | "UNKNOWN";
  approx_age: string;
  short_story: string;
  city: string;
  area: string;
  approx_lat: string | null;
  approx_lng: string | null;
  cover: string | null;
  monthly_goal: Money;
  total_raised: Money;
  raised_this_month: Money;
  progress: number;
  followers_count: number;
  sponsors_count: number;
  status: "ACTIVE" | "PAUSED" | "HIDDEN" | "ARCHIVED";
  featured: boolean;
  is_demo: boolean;
  is_following: boolean;
}

export interface AnimalPhoto {
  id: number;
  image: string;
  caption: string;
  order: number;
}

export interface AnimalDetail extends AnimalCard {
  sex_label: string;
  personality: string;
  story: string;
  daily_ration: string;
  feeder: PublicUser;
  photos: AnimalPhoto[];
  can_manage: boolean;
  top_sponsors: { id: number; display_name: string }[];
  created_at: string;
}

export interface MapAnimal {
  slug: string;
  name: string;
  species: Species;
  city: string;
  area: string;
  lat: string;
  lng: string;
  cover: string | null;
  progress: number;
}

export interface PostMedia {
  id: number;
  kind: "IMAGE" | "VIDEO";
  url: string;
}

export interface Post {
  id: number;
  animal: { slug: string; name: string; species: Species; cover: string | null };
  author: PublicUser;
  body: string;
  media: PostMedia[];
  likes_count: number;
  comments_count: number;
  liked: boolean;
  status: "PUBLISHED" | "HIDDEN";
  is_demo: boolean;
  created_at: string;
  can_manage: boolean;
}

export interface Comment {
  id: number;
  author: PublicUser;
  body: string;
  created_at: string;
  can_delete: boolean;
  is_demo: boolean;
}

export interface FoodLog {
  id: number;
  animal_slug: string;
  animal_name: string;
  author: PublicUser;
  fed_at: string;
  food_type: "KIBBLE" | "WET" | "HOMEMADE" | "MIXED" | "WATER";
  food_type_label: string;
  quantity: string;
  unit: string;
  cost: Money;
  notes: string;
  evidence: { id: number; kind: "IMAGE" | "VIDEO"; url: string }[];
  expense_status: "SUBMITTED" | "APPROVED" | "REJECTED" | null;
  is_demo: boolean;
  created_at: string;
}

export interface Expense {
  id: number;
  animal_slug: string;
  animal_name: string;
  feeder_name: string;
  food_log: number | null;
  amount: Money;
  description: string;
  vendor: string;
  purchased_on: string;
  status: "SUBMITTED" | "APPROVED" | "REJECTED";
  status_label: string;
  review_notes: string;
  receipts: { id: number; url: string }[];
  is_demo: boolean;
  created_at: string;
}

export type Interval = "WEEKLY" | "MONTHLY";

export interface DonationConfig {
  currency: string;
  suggested_amounts: Money[];
  min: Money;
  max: Money;
  provider: string;
  sandbox: boolean;
  intervals: { value: Interval; label: string }[];
}

export interface Checkout {
  payment_id: number;
  status: string;
  checkout_url: string;
  provider: string;
  amount: Money;
}

export type PaymentStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "REFUNDED";

export interface Payment {
  id: number;
  donation_id: number;
  target_label: string;
  animal_slug: string | null;
  interval: Interval | null;
  provider: string;
  status: PaymentStatus;
  status_label: string;
  status_detail: string;
  amount: Money;
  currency: string;
  checkout_url: string;
  created_at: string;
  is_demo: boolean;
}

export interface Donation {
  id: number;
  animal_slug: string | null;
  animal_name: string | null;
  target_label: string;
  amount: Money;
  currency: string;
  kind: string;
  kind_label: string;
  status: "PENDING" | "PAID" | "FAILED" | "CANCELLED" | "REFUNDED";
  status_label: string;
  message: string;
  anonymous: boolean;
  paid_at: string | null;
  created_at: string;
  payment_id: number | null;
  provider: string | null;
  is_demo: boolean;
}

export interface Subscription {
  id: number;
  animal_slug: string | null;
  animal_name: string | null;
  amount: Money;
  interval: Interval;
  interval_label: string;
  status: "PENDING" | "ACTIVE" | "PAST_DUE" | "CANCELLED";
  status_label: string;
  current_period_end: string | null;
  cancelled_at: string | null;
  created_at: string;
  is_demo: boolean;
}

export interface RecentDonation {
  id: number;
  name: string;
  amount: Money;
  target: string;
  animal_slug: string | null;
  paid_at: string;
  is_demo: boolean;
}

export interface SeriesPoint {
  month: string;
  raised: Money;
  disbursed: Money;
  spent: Money;
}

export interface FinanceSummary {
  raised: Money;
  refunded: Money;
  allocated: Money;
  disbursed: Money;
  documented_expenses: Money;
  pending_receipts: Money;
  general_fund_balance: Money | null;
  animal_funds_balance: Money;
  platform_balance: Money;
}

export interface Transparency extends FinanceSummary {
  series: SeriesPoint[];
  animals_active: number;
  feedings_this_month: number;
  feedings_total: number;
  approved_receipts: number;
  pending_receipts_count: number;
  includes_demo_data: boolean;
}

export interface Movement {
  id: number;
  transaction_id: string;
  entry_type: "DONATION" | "ALLOCATION" | "DISBURSEMENT" | "EXPENSE" | "REFUND";
  type_label: string;
  account: string;
  account_label: string;
  amount: Money;
  animal_name: string | null;
  animal_slug: string | null;
  memo: string;
  created_at: string;
  is_demo: boolean;
}

export interface AnimalTransparency extends FinanceSummary {
  monthly_goal: Money;
  raised_this_month: Money;
  series: SeriesPoint[];
  movements: Movement[];
  evidence: Expense[];
}

export interface PublicStats {
  animals: number;
  dogs: number;
  cats: number;
  sponsors: number;
  feeders: number;
  feedings: number;
  raised: Money;
  documented_expenses: Money;
  cities: number;
  includes_demo_data: boolean;
}

export interface Notification {
  id: number;
  kind: string;
  title: string;
  body: string;
  link: string;
  read_at: string | null;
  created_at: string;
}

export interface BadgeItem {
  code: string;
  name: string;
  description: string;
  icon: string;
  earned: boolean;
  awarded_at: string | null;
}

export interface SponsorDashboard {
  total_donated: Money;
  donations_count: number;
  animals_supported: number;
  general_fund_donated: Money;
  feedings_this_month_of_my_animals: number;
  animals: AnimalCard[];
  subscriptions: Subscription[];
  recent_donations: Donation[];
  badges: BadgeItem[];
}

export interface FeederAnimalRow {
  slug: string;
  name: string;
  species: Species;
  status: AnimalCard["status"];
  monthly_goal: Money;
  raised: Money;
  raised_this_month: Money;
  available_on_platform: Money;
  disbursed: Money;
  documented: Money;
  pending_receipts: Money;
  followers: number;
  last_fed_at: string | null;
  cover: string | null;
}

export interface FeederDashboard {
  animals: FeederAnimalRow[];
  totals: { disbursed: Money; pending_receipts: Money; documented: Money; feedings_this_month: number };
  recent_food_logs: FoodLog[];
  expenses: Expense[];
}

export interface AdminDashboard {
  finance: Record<keyof FinanceSummary, Money | null>;
  series: SeriesPoint[];
  users: Partial<Record<Role, number>>;
  animals: Record<string, number>;
  payments: Record<string, number>;
  pending: { verifications: number; reports: number; expenses: number; stale_payments: number };
  active_subscriptions: number;
  animals_funds: { slug: string; name: string; feeder: string; available: Money; pending_receipts: Money }[];
}

export interface AdminVerification extends Verification {
  user: PublicUser;
  user_email: string;
}

export interface AdminUser {
  id: number;
  email: string;
  display_name: string;
  role: Role;
  feeder_verified: boolean;
  is_active: boolean;
  is_demo: boolean;
  date_joined: string;
  last_login: string | null;
}

export type ReportTarget = "POST" | "COMMENT" | "ANIMAL";
export type ReportReason = "OUT_OF_SCOPE" | "FRAUD" | "ABUSE" | "SPAM" | "OFFENSIVE" | "PRIVACY" | "OTHER";

export interface AdminReport {
  id: number;
  target_type: ReportTarget;
  target_id: number;
  reason: ReportReason;
  reason_label: string;
  details: string;
  status: "OPEN" | "ACTIONED" | "DISMISSED";
  created_at: string;
  reporter_name: string;
  resolved_at: string | null;
  target_preview: { text: string; status: string; link: string } | null;
}

export interface Allocation {
  id: number;
  animal: string;
  animal_name: string;
  amount: Money;
  memo: string;
  created_by_name: string;
  created_at: string;
  is_demo: boolean;
}

export interface Disbursement {
  id: number;
  animal: string;
  animal_name: string;
  feeder_name: string;
  amount: Money;
  method: string;
  reference: string;
  memo: string;
  created_at: string;
  is_demo: boolean;
}

export interface LedgerAudit {
  credits: Money;
  debits: Money;
  entries: number;
  balanced: boolean;
  unbalanced_transactions: number;
  accounts: Record<string, Money>;
}

export interface AuditLogEntry {
  id: number;
  created_at: string;
  action: string;
  actor_name: string | null;
  object_type: string;
  object_id: string;
  metadata: Record<string, string>;
  ip: string | null;
}
