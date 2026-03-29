import gsap from "gsap";
import { throttle } from "lodash-es";

interface ListItemAnimation {
  el: HTMLElement;
  open: boolean;
  originalHeight: number;
  show: (options?: { duration?: number }) => gsap.core.Timeline;
  hide: (options?: { duration?: number }) => gsap.core.Timeline;
  animate: () => gsap.core.Timeline;
  toggle: () => gsap.core.Timeline;
}

export class FixedScroll extends EventTarget {
  private containerEl: HTMLElement;
  private listItems: ListItemAnimation[];
  private gsapController: gsap.core.Timeline;
  private fixedContElInitialTop: number = 0;
  private previousActiveIndex: number = -1;
  private _boundHandleScroll!: () => void; // To hold the throttled scroll handler, definite assignment assertion
  private abortCtrl = new AbortController();

  constructor(
    public params: {
      el: HTMLElement;
      selectors: {
        stickyContainer: string;
        list: string;
        heading: string;
        paragraph: string;
      };
    },
  ) {
    super();
    const { el, selectors } = params;

    // Removed the `if (!el)` check as 'el' is guaranteed to be HTMLElement by the type definition,
    // and `containerSelector` was an undeclared variable.
    this.containerEl = el;

    this.setupSticky()

    // Initialize listItems using the private makeList method
    this.listItems = Array.from(this.containerEl.querySelectorAll(selectors.list)).map((e) =>
      this.makeList({ listEl: e as HTMLElement }),
    );

    for (const item of this.listItems) {
      item.originalHeight = item.el.offsetHeight;
      item.hide();
    }

    this.gsapController = gsap.timeline({ paused: true });
    this.setup();
  }

  private setup() {
    // This line is crucial. It ensures the document has enough height to scroll
    // through all the "sections" implied by the list items.
    this.containerEl.style.minHeight = `${this.listItems.length * 150}vh`;

    // Get the initial top position of the fixed container relative to the document.
    this.fixedContElInitialTop = this.containerEl.offsetTop;

    window.addEventListener("resize", () => {
      for (const item of this.listItems) {
        item.show({ duration: 0 });
        item.originalHeight = item.el.offsetHeight;
        item.hide({ duration: 0 });
      }
    }, { signal: this.abortCtrl.signal });

    // Bind and throttle the scroll handler. Use arrow function for `handleScroll` to keep `this` context.
    this._boundHandleScroll = throttle(this.handleScroll, 16);
    window.addEventListener("scroll", this._boundHandleScroll, { signal: this.abortCtrl.signal });

    // Call the throttled handler once initially to set the correct state
    this._boundHandleScroll();

    this.abortCtrl.signal.addEventListener("abort", () => {
      this.containerEl.style.minHeight = '';
    })
  }

  setupSticky() {
    const sticky_container = document.querySelector(this.params.selectors.stickyContainer) as HTMLElement;

    if (!sticky_container) {
      throw new Error("Sticky container not found. Sticky container is required");
    }

    sticky_container.style.position = "sticky";
    sticky_container.style.top = "0";

    return this.abortCtrl.signal.addEventListener("abort", () => {
      sticky_container.style.position = "";
      sticky_container.style.top = "";
    })
  }

  // makeList is now a private method of the FixedScroll class
  private makeList({ listEl }: { listEl: HTMLElement }): ListItemAnimation {
    const heading = listEl.querySelector(this.params.selectors.heading) as HTMLElement;
    const paragraph = listEl.querySelector(this.params.selectors.paragraph) as HTMLParagraphElement;

    if (!heading) throw new Error("Heading not found");
    if (!paragraph) throw new Error("Paragraph not found");

    const headingHeight = heading?.offsetHeight || 0;

    return {
      el: listEl,
      open: false,
      originalHeight: 0, // This will be set by the FixedScroll constructor
      show({ duration = 0.4 } = {}) {
        return gsap
          .timeline()
          .to(
            paragraph,
            {
              y: 0,
              opacity: 1,
              duration: duration,
              ease: "power3.out", // Changed for smoother continuity
            },
            0,
          )
          .to(
            listEl,
            {
              height: this.originalHeight,
              duration: duration,
              ease: "power3.out", // Changed for smoother continuity
            },
            0,
          );
      },

      hide({ duration = 0.4 } = {}) {
        return gsap
          .timeline()
          .to(
            paragraph,
            {
              opacity: 0,
              y: -20,
              duration: duration,
              ease: "power3.out", // Changed for smoother continuity
            },
            0,
          )
          .to(
            listEl,
            {
              height: headingHeight,
              duration: duration,
              ease: "power3.out", // Changed for smoother continuity
            },
            0,
          );
      },

      animate() {
        return this.open ? this.show() : this.hide();
      },

      toggle() {
        this.open = !this.open;
        return this.animate();
      },
    };
  }

  // `handleScroll` uses an arrow function to lexically capture `this`
  private handleScroll = () => {
    const scrollPosition = window.scrollY - this.fixedContElInitialTop;
    const viewportHeight = window.innerHeight;
    const numItems = this.listItems.length;

    // Calculate current active index based on scroll position divided by viewport height.
    // Math.floor ensures we get the index of the item whose "section" the user is currently scrolling through.
    let currentActiveIndex = Math.floor(scrollPosition / viewportHeight);

    // Clamp currentActiveIndex to ensure it stays within the valid range of list items [0, numItems - 1].
    currentActiveIndex = Math.max(0, Math.min(currentActiveIndex, numItems - 1));

    // Calculate the scroll progress (0 to 1) within the currently active section.
    // 0 means at the very beginning of the section, 1 means at the very end (just before the next section).
    const scrollWithinCurrentSection = scrollPosition - currentActiveIndex * viewportHeight;
    let progress = scrollWithinCurrentSection / viewportHeight;

    // Clamp progress to be strictly within [0, 1]. This handles cases where scrollPosition
    // might slightly exceed the last item's logical end due to clamping of currentActiveIndex.
    progress = Math.max(0, Math.min(progress, 1));

    // Emit 'progress' event, notifying about scroll progress within the current section.
    this.dispatchEvent(
      new CustomEvent("progress", { detail: { activeIndex: currentActiveIndex, progress } }),
    );

    // Only update the active item's visual state and emit 'index' event
    // if the active index has actually changed.
    if (currentActiveIndex !== this.previousActiveIndex) {
      const previousActiveElement =
        this.previousActiveIndex !== -1 ? this.listItems[this.previousActiveIndex] : null;
      const currentActiveElement = this.listItems[currentActiveIndex];

      this._updateActiveItemState(currentActiveElement, previousActiveElement);

      this.previousActiveIndex = currentActiveIndex;

      // Emit 'index' event, notifying about a change in the active item index.
      this.dispatchEvent(new CustomEvent("index", { detail: currentActiveIndex }));
    }
  };

  private _updateActiveItemState(
    currentActiveElement: ListItemAnimation,
    previousActiveElement: ListItemAnimation | null,
  ) {
    if (previousActiveElement) {
      // If there was a previously active item, deactivate it
      previousActiveElement.open = false;
    }

    // Activate the new current item.
    currentActiveElement.open = true;

    this.animateList();
  }

  private animateList() {
    this.gsapController.pause();
    const accum = gsap.timeline({ paused: true });

    accum.add(
      this.listItems.map((entry) => entry.animate()),
      0,
    );

    accum.seek(0);
    this.gsapController = accum; // Update the internal controller reference
    this.gsapController.play();
  }

  /**
   * Subscribes a callback function to a specific event.
   * @param eventName The name of the event to subscribe to (e.g., 'index', 'progress').
   * @param callback The function to call when the event is emitted.
   * @returns A function to unsubscribe the callback.
   */
  public on<K extends keyof HTMLElementEventMap>(
    eventName: K,
    callback: (event: HTMLElementEventMap[K]) => void,
  ): () => void;
  public on(eventName: string, callback: EventListenerOrEventListenerObject): () => void {
    // Use addEventListener for compatibility with EventTarget
    this.addEventListener(eventName, callback as EventListener, { signal: this.abortCtrl.signal });
    return () => this.removeEventListener(eventName, callback as EventListener);
  }

  /**
   * Unsubscribes a previously registered callback function from a specific event.
   * @param eventName The name of the event.
   * @param callback The function to remove from the event's callback list.
   */
  public off(eventName: string, callback: EventListenerOrEventListenerObject): void {
    // Use removeEventListener for compatibility with EventTarget
    this.removeEventListener(eventName, callback as EventListener);
  }

  public destroy() {
    this.gsapController.kill(); // Kill any active GSAP animations
    this.abortCtrl.abort();
  }

  public get all() {
    return this.listItems;
  }
}
