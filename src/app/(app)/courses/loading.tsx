import { Skeleton } from "@/components/skeletons/Skeleton";
import { CoursesListSkeleton } from "./CoursesSkeleton";
import { screenTitle } from "@/lib/ui";

export default function CoursesLoading() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Courses</h1>
      <Skeleton className="h-[92px] w-full rounded-card" />
      <CoursesListSkeleton lignes={5} />
    </div>
  );
}
