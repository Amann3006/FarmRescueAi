export type UserRole = "farmer" | "buyer" | "admin";

export interface FarmerProfile {
  id: number;
  village: string;
  taluka: string;
  district: string;
  state: string;
  pincode: string;
  kisan_id: string;
  preferred_language: string;
  bio: string;
  payout_upi_or_bank: string;
  created_at: string;
  updated_at: string;
}

export interface BuyerProfile {
  id: number;
  business_name: string;
  buyer_type:
    | "food_processor"
    | "wholesaler"
    | "retailer"
    | "hotel_restaurant"
    | "exporter"
    | "fpo_bulk";
  buyer_type_display: string;
  gst_number: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  latitude: string | null;
  longitude: string | null;
  preferred_crops: string[];
  min_order_kg: string;
  max_order_kg: string;
  verified_business: boolean;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: number;
  email: string;
  full_name: string;
  phone: string;
  role: UserRole;
  is_verified: boolean;
  is_suspended: boolean;
  created_at: string;
  farmer_profile?: FarmerProfile | null;
  buyer_profile?: BuyerProfile | null;
}

export interface Farm {
  id: number;
  name: string;
  location_name: string;
  district: string;
  state: string;
  latitude: string | null;
  longitude: string | null;
  area_acres: string;
  soil_type: string;
  storage_facility: "none" | "shaded_shed" | "ventilated_godown" | "cold_storage";
  storage_facility_display: string;
  created_at: string;
  updated_at: string;
}

export interface BuyerRequirement {
  id: number;
  buyer_name: string;
  crop_name: string;
  min_quantity_kg: string;
  max_quantity_kg: string;
  preferred_quality: "any" | "grade_a" | "grade_b" | "processing";
  preferred_quality_display: string;
  max_price_per_kg: string | null;
  preferred_districts: string[];
  notes: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CropCategory {
  id: number;
  name: string;
  slug: string;
  perishability_tier: "high" | "medium" | "low";
  typical_storage_guidance: string;
}

export interface StockImage {
  id: number;
  image: string;
  image_url: string;
  caption: string;
  is_primary: boolean;
  uploaded_at: string;
}

export interface StockAnalysis {
  id: number;
  stock_listing: number;
  urgency_level: "low" | "moderate" | "high" | "critical";
  urgency_score: number;
  spoilage_risk_summary: string;
  recommended_selling_priority: string;
  suggested_price_min: string;
  suggested_price_max: string;
  suggested_buyer_categories: string[];
  explanation: string;
  confidence_note: string;
  analysis_source: "gemini_ai" | "rule_based_fallback";
  is_ai_generated: boolean;
  weather_context: Record<string, unknown>;
  created_at: string;
}

export interface StockListing {
  id: number;
  farmer_id: number;
  farmer_name: string;
  farmer_phone?: string;
  farm: number | null;
  farm_name?: string | null;
  crop_name: string;
  category: number | null;
  category_name?: string | null;
  quantity: string;
  unit: "kg" | "quintal" | "ton" | "crate";
  quantity_in_kg: string;
  quality_grade: "grade_a" | "grade_b" | "processing";
  quality_grade_display: string;
  harvest_date: string;
  preferred_pickup_date: string | null;
  location_name: string;
  district: string;
  state: string;
  latitude: string | null;
  longitude: string | null;
  expected_price_per_kg: string;
  minimum_acceptable_price: string;
  storage_conditions: string;
  storage_temperature_c: string | null;
  storage_humidity_pct: string | null;
  description: string;
  contact_preference: "platform_and_phone" | "platform_only" | "phone_morning";
  status: "draft" | "active" | "under_auction" | "sold" | "expired" | "cancelled";
  status_display: string;
  is_flagged: boolean;
  flag_reason: string;
  images: StockImage[];
  latest_analysis: StockAnalysis | null;
  active_auction_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface MarketPrice {
  id: number;
  crop_name: string;
  mandi_name: string;
  district: string;
  state: string;
  min_price_per_kg: string;
  modal_price_per_kg: string;
  max_price_per_kg: string;
  source_name: string;
  is_sample_data: boolean;
  recorded_at: string;
}

export interface BuyerMatch {
  id: number;
  stock_listing: number;
  buyer_id: number;
  buyer_name: string;
  buyer_type: string;
  buyer_type_display: string;
  buyer_city: string;
  buyer_district: string;
  buyer_state: string;
  match_score: number;
  reasons: string[];
  quantity_range_label: string;
  created_at: string;
}

export interface Bid {
  id: number;
  auction: number;
  buyer_id: number;
  buyer_name: string;
  buyer_type: string;
  buyer_city: string;
  amount_per_kg: string;
  total_amount: string;
  notes: string;
  is_winning: boolean;
  created_at: string;
}

export interface Auction {
  id: number;
  stock_listing: number;
  stock_summary: {
    id: number;
    crop_name: string;
    quantity: string;
    unit: string;
    quantity_in_kg: string;
    quality_grade: string;
    quality_grade_display: string;
    district: string;
    state: string;
    harvest_date: string;
    farmer_id: number;
    farmer_name: string;
    primary_image: string | null;
    urgency_level: string | null;
  };
  starting_bid_per_kg: string;
  minimum_acceptable_bid_per_kg: string;
  min_bid_increment: string;
  current_highest_bid_per_kg: string | null;
  bid_count: number;
  start_time: string;
  end_time: string;
  status: "scheduled" | "live" | "closed" | "accepted" | "cancelled";
  status_display: string;
  winning_bid: number | null;
  winning_buyer_name: string | null;
  transaction_id: number | null;
  bids?: Bid[];
  created_at: string;
  updated_at: string;
}

export interface DeliveryInfo {
  id: number;
  transporter_name: string;
  vehicle_number: string;
  driver_phone: string;
  pickup_window: string;
  estimated_arrival: string | null;
  tracking_note: string;
  updated_at: string;
}

export interface TransactionRecord {
  id: number;
  reference_code: string;
  farmer_id: number;
  farmer_name: string;
  buyer_id: number;
  buyer_name: string;
  stock_listing: number;
  crop_name: string;
  auction: number;
  winning_bid: number;
  quantity_kg: string;
  agreed_price_per_kg: string;
  gross_amount: string;
  transport_expense: string;
  other_expenses: string;
  net_estimated_earnings: string;
  pickup_date: string | null;
  delivery_address: string;
  status:
    | "bid_accepted"
    | "awaiting_confirmation"
    | "pickup_scheduled"
    | "in_transit"
    | "delivered"
    | "completed"
    | "cancelled"
    | "disputed";
  status_display: string;
  notes: string;
  delivery: DeliveryInfo | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: number;
  notification_type: string;
  title: string;
  message: string;
  action_url: string;
  is_read: boolean;
  created_at: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
