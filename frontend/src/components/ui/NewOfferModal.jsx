import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, LoaderCircle, Plus, X } from "lucide-react";
import { toast } from "react-toastify";
import Modal from "./Modal";
import TagInput from "./TagInput";
import { CONTENT_TYPES, MAX_TAGS, OfferSchema } from "../../utilities/OfferSchema";
import { createOffer } from "../../services/CreatorOffers";
import { ImageUpload } from "../../services/brands/ImageOffers";
import { getAuthErrorMessage } from "../../utilities/authError";

// the presign endpoint only accepts these
const IMAGE_TYPES = { "image/png": "png", "image/jpeg": "jpg" };
const MAX_IMAGE_MB = 5;

const defaultValues = { title: "", description: "", amount: "", delivery_days: "", content_type: "", tags: [] };

const labelClass = "mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-500";
const inputClass = (hasError) =>
  `w-full rounded-xl border bg-gray-50 py-3 px-4 text-sm outline-none transition focus:ring-2 ${
    hasError ? "border-red-300 focus:ring-red-100" : "border-gray-200 focus:border-blue-300 focus:ring-blue-50"
  }`;

const FieldError = ({ error }) => (error ? <p className="mt-1 text-xs text-red-500">{error.message}</p> : null);

export default function NewOfferModal({ open, onClose, onCreated }) {
  const [serverError, setServerError] = useState("");
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState("");
  const fileInputRef = useRef(null);

  const { register, control, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(OfferSchema),
    mode: "onTouched",
    defaultValues,
  });

  // free the object URL used for the preview when the image changes or the modal unmounts
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const clearImage = () => {
    setImage(null);
    setPreview("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = () => {
    reset(defaultValues);
    clearImage();
    setServerError("");
    onClose();
  };

  const onImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!IMAGE_TYPES[file.type]) {
      toast.error("Only PNG or JPG images are allowed.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
      toast.error(`Image must be ${MAX_IMAGE_MB}MB or smaller.`);
      e.target.value = "";
      return;
    }
    setImage(file);
    setPreview(URL.createObjectURL(file));
  };

  const onSubmit = async (data) => {
    setServerError("");
    try {
      let image_url = "";
      if (image) {
        // same presign flow as the avatar upload: get a short-lived URL, PUT the file straight to storage
        const { presigned_url, public_url } = await ImageUpload(IMAGE_TYPES[image.type]);
        await axios.put(presigned_url, image, { headers: { "Content-Type": image.type } });
        image_url = public_url;
      }

      const offer = await createOffer({ ...data, image_url });
      toast.success("Offer created.");
      onCreated(offer);
      handleClose();
    } catch (err) {
      console.error(err);
      setServerError(getAuthErrorMessage(err, "Could not create the offer. Please try again."));
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      locked={isSubmitting}
      title="New Offer"
      subtitle="List a micro-offer brands can book."
    >
      <form onSubmit={(e) => handleSubmit(onSubmit)(e)} noValidate className="space-y-5">
        {serverError && (
          <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-md px-3 py-2">{serverError}</p>
        )}

        {/* Cover image */}
        <div>
          <span className={labelClass}>Cover image (optional)</span>
          {preview ? (
            <div className="relative h-40 rounded-xl overflow-hidden border border-gray-100 bg-gray-100">
              <img src={preview} alt="Offer cover preview" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={clearImage}
                aria-label="Remove image"
                className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/90 text-gray-700 hover:bg-white shadow-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-28 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 flex flex-col items-center justify-center gap-1.5 text-gray-400 hover:border-blue-200 hover:text-blue-500 transition"
            >
              <ImagePlus className="w-6 h-6" />
              <span className="text-xs font-bold">PNG or JPG, up to {MAX_IMAGE_MB}MB</span>
            </button>
          )}
          <input ref={fileInputRef} type="file" accept="image/png,image/jpeg" onChange={onImageChange} className="hidden" />
        </div>

        <div>
          <label htmlFor="offer-title" className={labelClass}>Title</label>
          <input id="offer-title" placeholder="e.g. 30s TikTok product video" {...register("title")} className={inputClass(errors.title)} />
          <FieldError error={errors.title} />
        </div>

        <div>
          <label htmlFor="offer-description" className={labelClass}>Description</label>
          <textarea
            id="offer-description"
            rows={3}
            placeholder="What the brand gets, how many revisions, usage rights..."
            {...register("description")}
            className={`${inputClass(errors.description)} resize-none`}
          />
          <FieldError error={errors.description} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="offer-amount" className={labelClass}>Price (KES)</label>
            <input id="offer-amount" type="number" min="1" step="0.01" placeholder="5000" {...register("amount")} className={inputClass(errors.amount)} />
            <FieldError error={errors.amount} />
          </div>
          <div>
            <label htmlFor="offer-days" className={labelClass}>Delivery days</label>
            <input id="offer-days" type="number" min="1" step="1" placeholder="3" {...register("delivery_days")} className={inputClass(errors.delivery_days)} />
            <FieldError error={errors.delivery_days} />
          </div>
        </div>

        <div>
          <label htmlFor="offer-type" className={labelClass}>Content type</label>
          <select id="offer-type" {...register("content_type")} className={inputClass(errors.content_type)}>
            <option value="">Choose a type</option>
            {CONTENT_TYPES.map((type) => (
              <option key={type.value} value={type.value}>{type.label}</option>
            ))}
          </select>
          <FieldError error={errors.content_type} />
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
            {isSubmitting ? (image ? "Uploading..." : "Creating...") : "Create Offer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
