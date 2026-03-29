import { FixedScroll } from "./fixed-scroll";
import { SlideOne } from "./images-slide";

function main() {
  const container = document.querySelector('#fixed-cont') as HTMLElement;

  if (!container) {
    console.error("Element with ID 'fixed-cont' not found.");
    return;
  }

  const fixedScroll = new FixedScroll({
    el: container,
    selectors: {
      stickyContainer: "[data-sticky]",
      list: "li",
      heading: "h2",
      paragraph: "p",
    },
  });

  const setupImageIndexAnimation = (fixedScrollInstance: FixedScroll, { signal }: { signal: AbortSignal }) => {
    const images = Array.from({ length: 4 }, (_, index) => {
      return ({ url: `/images/${String(index + 1).padStart(2, '0')}.webp`, width: 2528, height: 2528 });
    })
    const imageHolder = container.querySelector("#image-holder");
    if (!imageHolder) {
      console.error("Element with ID 'image-holder' not found within '#fixed-cont'.");
      return;
    }
    const slideImages = new SlideOne({
      images: images,
      root: () => imageHolder
    })

    slideImages.loadImages().then(() => {
      setTimeout(() => {
        window.scrollTo({
          top: 2660,
          behavior: "smooth"
        })
      }, 2000)

      slideImages.showImageAtIndex(0);
    })

    const indexListener = (event: Event) => {
      if (signal.aborted) return;
      // @ts-expect-error
      slideImages.showImageAtIndex(event.detail);
    };

    fixedScrollInstance.addEventListener("index", indexListener, { signal });
  };

  const setupProgressAnimation = (fixedScrollInstance: FixedScroll, { signal }: { signal: AbortSignal }) => {
    const spans = Array.from(fixedScrollInstance.all).map((entry) => entry.el.querySelector("span"));
    let last_index = 0;

    if (spans.some(span => span === null)) {
      console.warn("Some span elements found for progress animation are missing.");
      // Filter out nulls to avoid errors later, though this indicates a deeper issue
      const validSpans = spans.filter((span): span is HTMLSpanElement => span !== null);
      if (validSpans.length === 0) {
        console.error("No valid span elements found for progress animation.");
        return;
      }
      spans.length = 0; // Clear and refill with valid spans
      spans.push(...validSpans);
    }

    if (spans.length === 0) {
      console.warn("No span elements found for progress animation.");
      return;
    }

    const progressListener = (event: Event) => {
      if (signal.aborted) return;

      // @ts-expect-error
      const { activeIndex, progress } = event.detail;
      const last_span_index = spans.length - 1;

      if (last_index !== activeIndex) {
        setProgress(last_index, 0);
      }

      if (activeIndex === last_span_index) {
        return setProgress(last_span_index, 1);
      } else {
        setProgress(last_span_index, 0);
      }

      setProgress(activeIndex, progress);
      last_index = activeIndex;
    };

    fixedScrollInstance.addEventListener("progress", progressListener, { signal });

    function setProgress(index: number, progress: number) {
      const span = spans[index];
      if (!span) {
        console.warn(`Span element at index ${index} is missing.`);
        return
      }
      span.style.height = `${progress * 100}%`;
    }
  };

  // Example of how to use setupProgressAnimation with AbortController
  const abortCtrl = new AbortController();

  setupProgressAnimation(fixedScroll, {
    signal: abortCtrl.signal
  });

  setupImageIndexAnimation(fixedScroll, { signal: abortCtrl.signal });
}


main()
