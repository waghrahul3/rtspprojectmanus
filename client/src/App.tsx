import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation } from "wouter";
import DashboardLayout from "./components/DashboardLayout";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Admin from "./pages/Admin";
import EmbedPlayer from "./pages/EmbedPlayer";
import Home from "./pages/Home";
import Organizations from "./pages/Organizations";
import OrganizationSignIn from "./pages/OrganizationSignIn";
import Subscription from "./pages/Subscription";

function Router() {
  const [location] = useLocation();
  const embedMatch = location.match(/^\/embed\/(\d+)$/);
  if (embedMatch) return <EmbedPlayer cameraId={Number(embedMatch[1])} />;

  // make sure to consider if you need authentication for certain routes
  return (
    <Switch>
      <Route path={"/sign-in"} component={OrganizationSignIn} />
      <Route path={"/"} component={Home} />
      <Route path={"/organizations"} component={OrganizationsRoute} />
      <Route path={"/subscription"} component={SubscriptionRoute} />
      <Route path={"/admin"} component={AdminRoute} />
      <Route path={"/404"} component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

function SubscriptionRoute() {
  return <DashboardLayout><Subscription /></DashboardLayout>;
}

function OrganizationsRoute() {
  return <DashboardLayout><Organizations /></DashboardLayout>;
}

function AdminRoute() {
  return <DashboardLayout><Admin /></DashboardLayout>;
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="dark"
        // switchable
      >
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
