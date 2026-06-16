import React from "react";

type Props = {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
};

export default function Section({ title, right, children, className = "", bodyClassName = "" }: Props) {
  return (
    <section
      className={`rounded-lg border border-neutral-200 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-pilar-default-bg2-dark/80 ${className}`}
    >
      <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="m-0 text-sm font-semibold text-neutral-800 dark:text-neutral-100">{title}</h3>
        {right ? <div className="flex flex-wrap gap-1.5">{right}</div> : null}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
