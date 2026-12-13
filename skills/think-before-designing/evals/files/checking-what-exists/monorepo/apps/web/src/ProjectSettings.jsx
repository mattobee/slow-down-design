import { Button } from "@acme/ui";
import { deleteProject } from "./api";

export function ProjectSettings({ project }) {
  return (
    <section>
      <h2>Danger zone</h2>
      <Button variant="danger" onClick={() => deleteProject(project.id)}>Delete project</Button>
    </section>
  );
}
