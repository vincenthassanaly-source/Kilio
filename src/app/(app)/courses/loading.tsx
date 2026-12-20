import { CoursesPageSkeleton } from "./CoursesSkeleton";
import { screenTitle } from "@/lib/ui";

export default function CoursesLoading() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Courses</h1>
      <CoursesPageSkeleton />
    </div>
  );
}
