import { lazy, Suspense } from "react";
import { Route, Switch } from "wouter";
import Portfolio from "./components/Portfolio";
import ProjectsPage from "./pages/Projects";

// Loaded on demand so the WebGL dial never weighs on the home page.
const TimeMachinePage = lazy(() => import("./pages/TimeMachine"));

function App() {
  return (
    <Switch>
      <Route path="/projects" component={ProjectsPage} />
      <Route path="/time-machine">
        <Suspense fallback={<div style={{ position: "fixed", inset: 0, background: "#0c0c0e" }} />}>
          <TimeMachinePage />
        </Suspense>
      </Route>
      <Route path="/" component={Portfolio} />
      <Route component={Portfolio} />
    </Switch>
  );
}

export default App;
