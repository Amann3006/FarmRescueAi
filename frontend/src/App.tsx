import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/AuthContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { LandingPage } from "@/pages/public/LandingPage";
import { AboutPage } from "@/pages/public/AboutPage";
import { HowItWorksPage } from "@/pages/public/HowItWorksPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { FarmerRegisterPage } from "@/pages/auth/FarmerRegisterPage";
import { BuyerRegisterPage } from "@/pages/auth/BuyerRegisterPage";
import { ProfilePage } from "@/pages/shared/ProfilePage";
import { NotificationsPage } from "@/pages/shared/NotificationsPage";
import { MarketplacePage } from "@/pages/marketplace/MarketplacePage";
import { StockDetailPage } from "@/pages/stock/StockDetailPage";
import { AuctionDetailPage } from "@/pages/auctions/AuctionDetailPage";
import { FarmerDashboardPage } from "@/pages/farmer/FarmerDashboardPage";
import { MyStockPage } from "@/pages/farmer/MyStockPage";
import { AddStockPage } from "@/pages/farmer/AddStockPage";
import { AIAnalysisPage } from "@/pages/farmer/AIAnalysisPage";
import { MarketPricesPage } from "@/pages/farmer/MarketPricesPage";
import { MyAuctionsPage } from "@/pages/farmer/MyAuctionsPage";
import { FarmerTransactionsPage } from "@/pages/farmer/FarmerTransactionsPage";
import { BuyerDashboardPage } from "@/pages/buyer/BuyerDashboardPage";
import { MyBidsPage } from "@/pages/buyer/MyBidsPage";
import { WonAuctionsPage } from "@/pages/buyer/WonAuctionsPage";
import { PurchaseHistoryPage } from "@/pages/buyer/PurchaseHistoryPage";
import { BuyerRequirementsPage } from "@/pages/buyer/BuyerRequirementsPage";
import { AdminDashboardPage } from "@/pages/admin/AdminDashboardPage";
import { AdminUsersPage } from "@/pages/admin/AdminUsersPage";
import { AdminListingsPage } from "@/pages/admin/AdminListingsPage";
import {
  AdminAuctionsPage,
  AdminTransactionsPage,
} from "@/pages/admin/AdminAuctionsPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10000,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <AuthProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL}>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register/farmer" element={<FarmerRegisterPage />} />
            <Route path="/register/buyer" element={<BuyerRegisterPage />} />
            <Route path="/marketplace" element={<MarketplacePage />} />
            <Route path="/stock/:id" element={<StockDetailPage />} />
            <Route path="/auctions/:id" element={<AuctionDetailPage />} />

            {/* Shared Authenticated */}
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />

            {/* Farmer Portal */}
            <Route
              path="/farmer/dashboard"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <FarmerDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/farmer/stock"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <MyStockPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/farmer/add-stock"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <AddStockPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/farmer/edit-stock/:id"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <AddStockPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/farmer/ai-analysis"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <AIAnalysisPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/farmer/market-prices"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <MarketPricesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/farmer/auctions"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <MyAuctionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/farmer/transactions"
              element={
                <ProtectedRoute allowedRoles={["farmer"]}>
                  <FarmerTransactionsPage />
                </ProtectedRoute>
              }
            />

            {/* Buyer Portal */}
            <Route
              path="/buyer/dashboard"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <BuyerDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/buyer/marketplace"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <MarketplacePage embeddedInShell />
                </ProtectedRoute>
              }
            />
            <Route
              path="/buyer/bids"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <MyBidsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/buyer/won"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <WonAuctionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/buyer/purchases"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <PurchaseHistoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/buyer/requirements"
              element={
                <ProtectedRoute allowedRoles={["buyer"]}>
                  <BuyerRequirementsPage />
                </ProtectedRoute>
              }
            />

            {/* Admin Portal */}
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <AdminUsersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/listings"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <AdminListingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/auctions"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <AdminAuctionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/transactions"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <AdminTransactionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/reports"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <AdminListingsPage flaggedOnly />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
            <Toaster position="top-right" richColors />
          </BrowserRouter>
        </AuthProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
