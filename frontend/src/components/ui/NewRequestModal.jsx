import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Plus } from "lucide-react";
import { toast } from "react-toastify";
import Modal from "./Modal";
import TagInput from "./TagInput";
import { CONTENT_TYPES, MAX_TAGS, PLATFORMS, RequestSchema } from "../../utilities/OfferSchema";
import { createBrandRequest } from "../../services/brands/BrandDashboard";
import { getAuthErrorMessage } from "../../utilities/authError";

const defaultValues = { title: "", description: "", amount: "", platform: "", deadline: "", content_type: "", tags: [] };

const labelClass = "mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-500";
const inputClass = (hasError) =>
  `w-full rounded-xl border bg-gray-50 py-3 px-4 text-sm outline-none transition focus:ring-2 ${
    hasError ? "border-red-300 focus:ring-red-100" : "border-gray-200 focus:border-blue-300 focus:ring-blue-50"
  }`;

// list fields (tags) nest as { "0": ["msg"] }, so dig until the first string
const firstServerMessage = (value) => {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return firstServerMessage(value[0]);
  if (value && typeof value === "object") return firstServerMessage(Object.values(value)[0]);
  return "Invalid value.";
};

const FieldError = ({ error }) => (error ? <p className="mt-1 text-xs text-red-500">{error.message}</p> : null);

export default function NewRequestModal({ open, onClose, onCreated }) {
  const [serverError, setServerError] = useState("");

  const { register, control, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(RequestSchema),
    mode: "onTouched",
    defaultValues,
  });

  const handleClose = () => {
    reset(defaultValues);
    setServerError("");
    onClose();
  };

  const onSubmit = async (data) => {
    setServerError("");
    try {
      // optional fields left empty are sent as null / left out so the backend stores nothing for them
      const created = await createBrandRequest({ ...data, deadline: data.deadline || null });
      toast.success("Request posted. Creators can now send proposals.");
      onCreated?.(created);
      handleClose();
    } catch (err) {
      console.error(err);
      // backend 400s: { error: "<first message>", details: { field: ["msg", ...] } } -> show each under its input
      const details = err.response?.data?.details;
      if (details && typeof details === "object") {
        Object.entries(details).forEach(([field, messages]) => {
          if (field in defaultValues) {
            setError(field, { type: "server", message: firstServerMessage(messages) });
          }
        });
      }
      setServerError(getAuthErrorMessage(err, "Could not post the request. Please try again."));
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      locked={isSubmitting}
      title="New Request"
      subtitle="Post a brief and let creators send you proposals."
    >
      <form onSubmit={(e) => handleSubmit(onSubmit)(e)} noValidate className="space-y-5">
        {serverError && (
          <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-md px-3 py-2">{serverError}</p>
        )}

        <div>
          <label htmlFor="request-title" className={labelClass}>Title</label>
          <input id="request-title" placeholder="e.g. Back-to-school Instagram campaign" {...register("title")} className={inputClass(errors.title)} />
          <FieldError error={errors.title} />
        </div>

        <div>
          <label htmlFor="request-description" className={labelClass}>Brief</label>
          <textarea
            id="request-description"
            rows={3}
            placeholder="What you need, key messages, deliverables..."
            {...register("description")}
            className={`${inputClass(errors.description)} resize-none`}
          />
          <FieldError error={errors.description} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="request-amount" className={labelClass}>Budget (KES)</label>
            <input id="request-amount" type="number" min="1" step="0.01" placeholder="20000" {...register("amount")} className={inputClass(errors.amount)} />
            <FieldError error={errors.amount} />
          </div>
          <div>
            <label htmlFor="request-deadline" className={labelClass}>Deadline (optional)</label>
            <input
              id="request-deadline"
              type="date"
              min={new Date().toLocaleDateString("en-CA")}
              {...register("deadline")}
              className={inputClass(errors.deadline)}
            />
            <FieldError error={errors.deadline} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="request-platform" className={labelClass}>Platform (optional)</label>
            <select id="request-platform" {...register("platform")} className={inputClass(errors.platform)}>
              <option value="">Any</option>
              {PLATFORMS.map((platform) => (
                <option key={platform.value} value={platform.value}>{platform.label}</option>
              ))}
            </select>
            <FieldError error={errors.platform} />
          </div>
          <div>
            <label htmlFor="request-type" className={labelClass}>Content type (optional)</label>
            <select id="request-type" {...register("content_type")} className={inputClass(errors.content_type)}>
              <option value="">Any</option>
              {CONTENT_TYPES.map((type) => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
            <FieldError error={errors.content_type} />
          </div>
        </div>

        <div>
          <span className={labelClass}>Tags (up to {MAX_TAGS})</span>
          <Controller
            name="tags"
            control={control}
            render={({ field }) => <TagInput value={field.value} onChange={field.onChange} max={MAX_TAGS} />}
          />
          <FieldError error={errors.tags} />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="px-4 py-2.5 bg-white border border-gray-200 text-gray-700 font-bold text-sm rounded-xl hover:bg-gray-50 transition disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white text-sm font-semibold rounded-xl hover:bg-gray-800 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isSubmitting ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {isSubmitting ? "Posting..." : "Post Request"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
