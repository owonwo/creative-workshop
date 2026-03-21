import gsap from "gsap";
import { throttle } from 'lodash-es'
import { SlideOne } from "./images-slide";

type ActiveIndexCallback = (index: number) => void;

interface ListItemAnimation {
  el: HTMLElement;
  open: boolean;
  originalHeight: number;
  show: (options?: { duration?: number }) => gsap.core.Timeline;
  hide: (options?: { duration?: number }) => gsap.core.Timeline;
  animate: () => gsap.core.Timeline;
  toggle: () => gsap.core.Timeline;
}

class FixedScroll {
  private containerEl: HTMLElement;
  private listItems: ListItemAnimation[];
  private gsapController: gsap.core.Timeline;
  private fixedContElInitialTop: number = 0;
  private previousActiveIndex: number = -1;
  private _boundHandleScroll: () => void; // To hold the throttled scroll handler
  private subscribers: ActiveIndexCallback[] = []; // Array to hold subscription callbacks

  constructor({ el }: { el: HTMLElement }) {

    if (!el) {
      throw new Error(`Element ${containerSelector} not found.`);
    }

    this.containerEl = el as HTMLElement;

    // Initialize listItems using the private makeList method
    this.listItems = Array.from(this.containerEl.querySelectorAll("li"))
      .map(e => this.makeList({ listEl: e }));

    this.listItems.forEach((item) => {
      item.originalHeight = item.el.offsetHeight;
      item.hide();
    });

    this.gsapController = gsap.timeline({ paused: true });

    this.setup();
  }

  // makeList is now a private method of the FixedScroll class
  private makeList({ listEl }: { listEl: HTMLElement }): ListItemAnimation {
    const heading = listEl.querySelector("h2");
    const paragraph = listEl.querySelector("p");

    if (!heading) throw new Error('Heading not found');
    if (!paragraph) throw new Error('Paragraph not found');

    const headingHeight = heading?.offsetHeight || 0;

    return {
      el: listEl,
      open: false,
      originalHeight: 0, // This will be set by the FixedScroll constructor
      show({ duration = 0.4 } = {}) {
        return gsap.timeline()
          .to(paragraph, {
            y: 0,
            opacity: 1,
            duration: duration,
            ease: "power3.out", // Changed for smoother continuity
          }, 0)
          .to(listEl, {
            height: this.originalHeight,
            duration: duration,
            ease: "power3.out", // Changed for smoother continuity
          }, 0);
      },

      hide({ duration = 0.4 } = {}) {
        return gsap.timeline()
          .to(paragraph, {
            opacity: 0,
            y: -20,
            duration: duration,
            ease: "power3.out", // Changed for smoother continuity
          }, 0)
          .to(listEl, {
            height: headingHeight,
            duration: duration,
            ease: "power3.out", // Changed for smoother continuity
          }, 0);
      },

      animate() {
        return this.open ? this.show() : this.hide();
      },

      toggle() {
        this.open = !this.open;
        return this.animate();
      }
    };
  }

  private setup() {
    console.log(this.listItems);

    // This line is crucial. It ensures the document has enough height to scroll
    // through all the "sections" implied by the list items.
    this.containerEl.style.minHeight = `${this.listItems.length * 100}vh`;

    // Get the initial top position of the fixed container relative to the document.
    this.fixedContElInitialTop = this.containerEl.offsetTop;

    // Bind and throttle the scroll handler. Use arrow function for `handleScroll` to keep `this` context.
    this._boundHandleScroll = throttle(this.handleScroll, 16);
    window.addEventListener("scroll", this._boundHandleScroll);

    // Call the throttled handler once initially to set the correct state
    this._boundHandleScroll();
  }

  // `handleScroll` uses an arrow function to lexically capture `this`
  private handleScroll = () => {
    const scrollPosition = window.scrollY - this.fixedContElInitialTop;
    const viewportHeight = window.innerHeight;

    let currentActiveIndex = Math.floor(scrollPosition / viewportHeight);

    currentActiveIndex = Math.max(0, Math.min(currentActiveIndex, this.listItems.length - 1));

    console.log("Current active index:", currentActiveIndex);

    if (currentActiveIndex !== this.previousActiveIndex) {
      const previousActiveElement = this.previousActiveIndex !== -1 ? this.listItems[this.previousActiveIndex] : null;
      const currentActiveElement = this.listItems[currentActiveIndex];

      this._updateActiveItemState(currentActiveElement, previousActiveElement);

      this.previousActiveIndex = currentActiveIndex;

      // Notify all subscribers about the new active index
      this.subscribers.forEach(callback => callback(currentActiveIndex));
    }
  };

  private _updateActiveItemState(
    currentActiveElement: ListItemAnimation,
    previousActiveElement: ListItemAnimation | null
  ) {
    if (previousActiveElement) {
      // If there was a previously active item, deactivate it
      previousActiveElement.open = false;
    }

    // Activate the new current item.
    // The original code had `if (previousActiveIndex)` which could be problematic if previousActiveIndex was 0.
    // This correction ensures the current element is always activated.
    currentActiveElement.open = true;

    this.animateList();
  }

  private animateList() {
    this.gsapController.pause();
    const accum = gsap.timeline({ paused: true });

    accum.add(this.listItems.map((entry) => entry.animate()), 0)

    accum.seek(0);
    this.gsapController = accum; // Update the internal controller reference
    this.gsapController.play();
  }

  /**
   * Subscribes a callback function to be called when the active index changes.
   * @param callback The function to call with the new active index.
   * @returns A function to unsubscribe the callback.
   */
  public subscribe(callback: ActiveIndexCallback): () => void {
    this.subscribers.push(callback);
    return () => this.unsubscribe(callback);
  }

  /**
   * Unsubscribes a previously registered callback function.
   * @param callback The function to remove from the subscribers list.
   */
  public unsubscribe(callback: ActiveIndexCallback): void {
    this.subscribers = this.subscribers.filter(sub => sub !== callback);
  }

  // Optional: A public method to clean up event listeners if the component is ever removed
  public destroy() {
    window.removeEventListener("scroll", this._boundHandleScroll);
    this.gsapController.kill(); // Kill any active GSAP animations
    this.subscribers = []; // Clear all subscribers
  }

  // Expose listItems for debugging if needed, replacing window.all
  public get all() {
    return this.listItems;
  }
}

const container = document.querySelector('#fixed-cont')!;

// Instantiate the FixedScroll object
const fixedScroll = new FixedScroll({ el: container });

const images = Array.from({ length: 4 }, (_, index) => {
  return ({ url: `/images/${String(index + 1).padStart(2, '0')}.webp`, width: 2528, height: 2528 });
})
const slideImages = new SlideOne({
  images: images,
  root: () => container.querySelector("#image-holder")!
})

slideImages.loadImages().then(() => {
  slideImages.showImageAtIndex(0);
})
// slideImages.start();

// If global access to `all` is still desired, expose it:
// (window as any).all = fixedScroll.all;

// Example of how to subscribe:
const unsubscribeFromFixedScroll = fixedScroll.subscribe((index) => {
  slideImages.showImageAtIndex(index);
});

// To unsubscribe later:
// unsubscribeFromFixedScroll();

// No longer need to assign animateList to window, it's an internal method.
// window.animateList = function animateList() { ... }
