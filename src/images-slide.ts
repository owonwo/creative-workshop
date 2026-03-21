import { pipe } from 'effect';
import * as Arr from 'effect/Array'
import gsap from "gsap";

type MediaItem = ReturnType<SlideOne['make']>; // Helper type for clarity

export class SlideOne {
  enterDuration: number = 1

  private _loadedMediaItems: MediaItem[] = []; // Stores the objects created by `make`

  constructor(
    public params: {
      root: () => Element
      images: { url: string; width: number; height: number }[]
      transitionDelay?: number
      enterDuration?: number
    },
  ) {
    console.assert(params.images.length > 0, '[SlideOne] At least one image must be provided')
    this.enterDuration = params.enterDuration ?? 1
  }

  make(entry: { url: string }) {
    const img_el = document.createElement('img')

    const enterDuration = this.enterDuration

    const HIDE = 'polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)'
    const SHOW = 'polygon(0% 100%, 100% 100%, 100% 0%, 0% 0%)'
    const HIDE_UP = 'polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)'

    img_el.src = entry.url
    img_el.style.clipPath = HIDE

    // img_el.style.top = `${index * 20}px`
    // img_el.style.left = `${index * 20}px`

    return {
      el: img_el,
      enter(style = {}, option = {}) {
        // Ensure the element starts from the HIDE state before animating to SHOW.
        // This is crucial if the element was previously visible, removed, and then re-appended.
        img_el.style.clipPath = HIDE;
        return gsap.to(
          img_el,
          {
            ...style,
            clipPath: SHOW,
            duration: enterDuration,
            ease: 'back.out',
            ...option,
          },
        )
      },

      exit(style = {}, option: gsap.TweenVars = { onComplete: () => { } }) {
        // Ensure that img_el.style.clipPath = HIDE is executed,
        // and any option.onComplete provided by the caller is also executed.
        const combinedOnComplete = () => {
          img_el.style.clipPath = HIDE;

          if (option.onComplete && typeof option.onComplete === 'function') {
            option.onComplete();
          }
        };

        return gsap.to(
          img_el,
          {
            ...style,
            clipPath: HIDE_UP,
            ...option,
            duration: option.duration ?? enterDuration,
            onComplete: combinedOnComplete, // Pass the combined onComplete
          },
        )
      },
    }
  }

  async loadImages() {
    const ph_img = this.params.root().querySelector('img');

    if (!ph_img) {
      throw new Error("Placeholder `img` must be provided with classnames");
    }

    // NOTE: `pipe` and `Arr` are not defined, and are outside the scope of
    // "switching framer motion api to gsap". They are left as-is as per instructions.
    const mms = pipe(
      this.params.images,
      Arr.map((entry) => {
        if (!entry.url) return null
        return this.make({ url: entry.url })
      }),
      Arr.filter((e) => e !== null),
    ) as MediaItem[]; // Cast for type safety

    const promises = mms.map((entry) => {
      return new Promise<MediaItem>((res) => { // Type the Promise correctly
        entry.el.setAttribute('class', ph_img.getAttribute('class') ?? "");

        entry.el.addEventListener('load', () => {
          res(entry)
        })
      })
    })


    const images = await Promise.all(promises);
    this._loadedMediaItems = images; // Store the loaded image items
    ph_img.remove();

    return images;
  }

  async start() {
    const { transitionDelay = 1000, root } = this.params
    // `loadImages` will populate `this._loadedMediaItems`.
    const mms = await this.loadImages() // `mms` here is essentially `this._loadedMediaItems`

    for await (const m of mms) {
      if (!m) {
        continue
      }

      root().appendChild(m.el)
      await delay(transitionDelay)
      await m.enter()
    }
    // After `start()` completes, all images are in the DOM and visible.
    // The `_activeImageIndex` remains `null` until `showImageAtIndex` is called.
  }

  /**
   * Displays the image at the given index, making it the "active" image.
   *
   * 1. Removes the target image from the DOM if it's already there (to prepare for re-animation).
   * 2. If the target image is already the currently tracked active image (and visibly active),
   *    no action is taken.
   * 3. All other images previously loaded by `SlideOne` and currently in the DOM
   *    will be animated out and removed.
   * 4. The target image will then be appended to the DOM and animated in.
   *
   * @param index The index of the image to display.
   */
  async showImageAtIndex(index: number) {
    if (index < 0 || index >= this._loadedMediaItems.length) {
      console.warn(`[SlideOne] Index ${index} is out of bounds. No image to show.`);
      return;
    }

    const newMediaItem = this._loadedMediaItems[index];
    const rootEl = this.params.root();

    // The active image is defined as the last child of the root element.
    // If the source of the requested image matches the source of the current active image, do nothing.
    const currentActiveElement = rootEl.lastElementChild;

    if (currentActiveElement instanceof HTMLImageElement && currentActiveElement.src === newMediaItem.el.src) {
      console.log(`[SlideOne] Image at index ${index} is already the active image (last child) and displayed. Doing nothing.`);
      return;
    }

    // const exitAnimations: (() => Promise<unknown>)[] = [];

    // Iterate through all loaded media items to manage their state
    for (const mediaItem of this._loadedMediaItems) {
      if (rootEl.contains(mediaItem.el)) {
        if (mediaItem === newMediaItem) {
          mediaItem.el.remove();
        }
      }
    }

    // Append the new image and animate it in.
    // At this point, newMediaItem.el should not be in the DOM.
    rootEl.appendChild(newMediaItem.el);
    await newMediaItem.enter();
  }

  async close() {
    const images = this.params.root().querySelectorAll('img')

    if (!images) return
    if (images.length < 1) return

    const lastImage = images[images.length - 1]

    for (const image of images) {
      if (image !== lastImage) {
        gsap.to(
          image,
          {
            clipPath: 'polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)',
            duration: 0.4,
            onComplete: () => {
              image.remove()
            },
          },
        )
      }
    }

    await gsap.to(
      lastImage,
      {
        clipPath: 'polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)',
        duration: 0.4,
        delay: 0.12,
        onComplete: () => {
          lastImage.remove()
        },
      },
    )
  }
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
