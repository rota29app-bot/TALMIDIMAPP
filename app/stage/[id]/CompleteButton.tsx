"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { stageOrder } from "../../data";
import { createClient } from "../../../utils/supabase/client";

export default function CompleteButton({
  id,
  dayIndex,
  canComplete = true,
}: {
  id: string;
  dayIndex: number;
  canComplete?: boolean;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [isCompleted, setIsCompleted] = useState(false);
  const [completionError, setCompletionError] = useState("");

  const handleComplete = async () => {
    if (!canComplete || isCompleted) return;

    setIsCompleted(true);
    setCompletionError("");

    const nextDay = Math.min(dayIndex + 1, 21);
    const isMarco = dayIndex + 1 === 8;
    const isConquista = dayIndex + 1 > 21;

    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      const userId = session?.user?.id;

      if (sessionError || !userId) {
        throw new Error("Sua sessão expirou. Entre novamente e tente concluir.");
      }

      const { error: progressError } = await supabase
        .from("user_daily_progress")
        .upsert({
          user_id: userId,
          stage_id: id,
          day_index: nextDay,
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id, stage_id" });

      if (progressError) throw progressError;

      localStorage.setItem(`talmidim-day-${id}`, nextDay.toString());

      if (isMarco) {
        const currentIndex = stageOrder.indexOf(id);
        const { data: unlockData, error: unlockReadError } = await supabase
          .from("user_stage_unlocks")
          .select("current_stage_index")
          .eq("user_id", userId)
          .single();

        if (unlockReadError && unlockReadError.code !== "PGRST116") {
          throw unlockReadError;
        }

        const currentProgress = unlockData?.current_stage_index ?? 0;

        if (currentIndex >= currentProgress && currentIndex + 1 < stageOrder.length) {
          const nextIndex = currentIndex + 1;
          const { error: unlockWriteError } = await supabase
            .from("user_stage_unlocks")
            .upsert({
              user_id: userId,
              current_stage_index: nextIndex,
              updated_at: new Date().toISOString(),
            }, { onConflict: "user_id" });

          if (unlockWriteError) throw unlockWriteError;
          localStorage.setItem("talmidim-progress", nextIndex.toString());
        }
      }

      setTimeout(() => {
        if (isConquista) {
          router.push(`/congratulations?stage=${id}`);
        } else if (isMarco) {
          router.push(`/marco?stage=${id}`);
        } else {
          router.push("/");
        }
      }, 1500);
    } catch {
      setIsCompleted(false);
      setCompletionError("Não foi possível salvar seu progresso. Verifique a conexão e tente novamente.");
    }
  };

  return (
    <div className="flex flex-col items-center w-full">
      <button
        onClick={handleComplete}
        disabled={isCompleted || !canComplete}
        className={`w-3/4 max-w-[250px] py-3 rounded-xl font-bold text-lg shadow-md transition-all duration-300 ${
          !canComplete
            ? "bg-[#c69c6d]/30 text-white/60 cursor-not-allowed"
            : isCompleted
            ? "bg-[#c69c6d] text-white scale-100"
            : "bg-[#c69c6d] text-white active:scale-95"
        }`}
      >
        {isCompleted ? "Concluído" : "Concluir"}
      </button>
      {completionError && (
        <p role="alert" className="text-sm text-red-600 text-center mt-3">
          {completionError}
        </p>
      )}
      <p className="text-[13px] font-medium text-[#1a202c]/70 text-center mt-3">
        Não avance sem praticar.
      </p>
    </div>
  );
}
