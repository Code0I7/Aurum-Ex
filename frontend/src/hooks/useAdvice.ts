import { useQuery } from "@tanstack/react-query";
import { fetchAdvice } from "@/api/advice";

export function useAdvice(year: number, month: number) {
  return useQuery({ queryKey: ["advice", year, month], queryFn: () => fetchAdvice(year, month) });
}
