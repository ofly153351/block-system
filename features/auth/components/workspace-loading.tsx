import { workspaceContent } from "../content";

export function WorkspaceLoading() {
  return (
    <main className="workspace-page">
      <p className="workspace-loading" role="status">
        <span className="spinner" aria-hidden="true" />
        {workspaceContent.loading}
      </p>
    </main>
  );
}
