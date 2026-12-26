import { Suspense } from "react";
import AgendaView from "@/views/student/Agenda/agenda-view";

export default function AgendaPage() {
  return (
    <Suspense>
      <AgendaView />
    </Suspense>
  );
}
