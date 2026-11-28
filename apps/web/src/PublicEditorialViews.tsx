import type { ComponentType, ReactNode } from "react";
import { copy, type Locale } from "../../../packages/i18n/src";

type PhotoButtonProps = {
  assetId: string;
  locale: Locale;
  onOpen: (id: string) => void;
  className?: string;
  sizes?: string;
  label?: string;
};

type EditorialProps = {
  locale: Locale;
  onPhotoOpen: (id: string) => void;
  PhotoButton: ComponentType<PhotoButtonProps>;
};

export function StoryView({ locale, onPhotoOpen, PhotoButton, cmsContent, visitContent }: EditorialProps & { cmsContent: ReactNode; visitContent: ReactNode }) {
  const text = copy[locale];
  return (
    <article className="editorial-page story-page">
      <div className="editorial-hero page-width">
        <div className="editorial-hero__copy">
          <p className="eyebrow eyebrow--dark">01 / {text.storyKicker}</p>
          <h1>{text.storyPage}</h1>
          <p>{text.storyBody}</p>
        </div>
        <PhotoButton assetId="FB-000025" locale={locale} onOpen={onPhotoOpen} className="editorial-hero__photo" sizes="(max-width: 820px) 100vw, 55vw" />
      </div>
      <section className="story-page__body section-pad">
        <div className="narrow-copy page-width">
          <p className="eyebrow eyebrow--dark">NONNA · ISAN COUNTRYSIDE</p>
          <h2>{text.storyTitle}</h2>
          <p>{text.storyBody}</p>
          <p className="pending-copy">{text.pending}</p>
        </div>
      </section>
      {cmsContent}
      {visitContent}
    </article>
  );
}

export function ExperiencesView({ locale, onPhotoOpen, PhotoButton, children }: EditorialProps & { children: ReactNode }) {
  const text = copy[locale];
  return (
    <article className="editorial-page experiences-page">
      <div className="experiences-heading page-width">
        <p className="eyebrow eyebrow--dark">02 / {text.countrysideKicker}</p>
        <h1>{text.experiencePage}</h1>
        <p>{text.pending}</p>
      </div>
      <div className="experience-feature page-width">
        <PhotoButton assetId="FB-000036" locale={locale} onOpen={onPhotoOpen} className="experience-feature__photo" sizes="(max-width: 820px) 100vw, 68vw" />
        <div className="experience-feature__copy">
          <span className="section-index">01 / 03</span>
          <h2>{text.countrysideTitle}</h2>
          <p>{text.countrysideBody}</p>
        </div>
      </div>
      <div className="experience-pair page-width">
        <PhotoButton assetId="FB-000071" locale={locale} onOpen={onPhotoOpen} className="experience-pair__photo" sizes="(max-width: 720px) 88vw, 42vw" label={text.night} />
        <PhotoButton assetId="FB-000022" locale={locale} onOpen={onPhotoOpen} className="experience-pair__photo" sizes="(max-width: 720px) 88vw, 42vw" label={text.night} />
      </div>
      {children}
      <div className="page-width experiences-page__note"><p>{text.pending}</p></div>
    </article>
  );
}

export function GalleryView({ locale, onPhotoOpen, PhotoButton, photoIds }: EditorialProps & { photoIds: string[] }) {
  const text = copy[locale];
  return (
    <article className="gallery-page">
      <div className="gallery-page__heading page-width">
        <p className="eyebrow eyebrow--dark">03 / {text.galleryKicker}</p>
        <h1>{text.galleryPage}</h1>
        <p>{text.pending}</p>
      </div>
      <div className="gallery-masonry page-width">
        {photoIds.map((id, index) => (
          <PhotoButton
            key={id}
            assetId={id}
            locale={locale}
            onOpen={onPhotoOpen}
            className={`masonry-photo masonry-photo--${(index % 5) + 1}`}
            sizes="(max-width: 720px) 82vw, (max-width: 1100px) 46vw, 30vw"
            label={String(index + 1).padStart(2, "0")}
          />
        ))}
      </div>
      <p className="page-width gallery-page__note">{text.footerNote}</p>
    </article>
  );
}
