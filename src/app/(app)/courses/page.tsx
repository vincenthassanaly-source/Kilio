import { Suspense } from "react";
import { connection } from "next/server";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { makeServerQueryClient } from "@/lib/query/server-client";
import { queryKeys } from "@/lib/query/keys";
import { getCoursesItemsEnCache } from "@/lib/courses/cache";
import { CoursesView } from "./CoursesView";
import { CoursesPageSkeleton } from "./CoursesSkeleton";
import { screenTitle } from "@/lib/ui";

// Composant async sous <Suspense> (titre dans la coquille statique) : précharge `courses` côté serveur (voir
// DashboardTachesCard.tsx pour le patron), hydraté avant que CoursesView ne
// prenne le relais côté client.
async function CoursesPrechargees() {
  await connection();
  const queryClient = makeServerQueryClient();
  await queryClient.prefetchQuery({ queryKey: queryKeys.courses, queryFn: getCoursesItemsEnCache });

  // Change à chaque rendu serveur : CoursesView y remet alors les gestes en file.
  const luLe = queryClient.getQueryState(queryKeys.courses)?.dataUpdatedAt ?? 0;

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <CoursesView luLe={luLe} />
    </HydrationBoundary>
  );
}

export default function CoursesPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Courses</h1>
      <Suspense fallback={<CoursesPageSkeleton />}>
        <CoursesPrechargees />
      </Suspense>
    </div>
  );
}
