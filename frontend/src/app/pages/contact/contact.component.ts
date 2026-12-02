import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
  FormGroup,
  FormControl,
} from '@angular/forms';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { EMPTY, catchError, finalize, forkJoin, of, switchMap } from 'rxjs';

import { SocialLinksComponent } from '../../components/social-links/social-links.component';
import { StreamingLinksComponent } from '../../components/streaming-links/streaming-links.component';
import { SocialLinks } from '../../models/social-links/social-links.model';
import { StreamingLinks } from '../../models/streaming-links/streaming-links.model';
import { BandService } from '../../services/band/band.service';
import { BandLinksService } from '../../services/band-links/band-links.service';

/** Strongly typed contact form. */
type ContactFormGroup = FormGroup<{
  name: FormControl<string>;
  email: FormControl<string>;
  subject: FormControl<string>;
  message: FormControl<string>;
}>;

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    HttpClientModule,
    SocialLinksComponent,
    StreamingLinksComponent,
  ],
  templateUrl: './contact.component.html',
  styleUrls: ['./contact.component.scss'],
  changeDetection: ChangeDetectionStrategy.Default,
})
export class ContactComponent implements OnInit {
  submitted = false;
  sending = false;
  successMessage = '';
  errorMessage = '';
  contactForm!: ContactFormGroup;

  socialLinks?: SocialLinks;
  streamingLinks?: StreamingLinks;

  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly bandService = inject(BandService);
  private readonly bandLinksService = inject(BandLinksService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly homepageBandSlug = 'mosai-canvas';

  ngOnInit(): void {
    this.contactForm = this.fb.nonNullable.group({
      name: this.fb.nonNullable.control('', [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(50),
      ]),
      email: this.fb.nonNullable.control('', [
        Validators.required,
        Validators.email,
      ]),
      subject: this.fb.nonNullable.control('', [Validators.maxLength(100)]),
      message: this.fb.nonNullable.control('', [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(1000),
      ]),
    });

    this.loadLinks();
  }

  onSubmit(): void {
    if (this.sending) return;

    this.submitted = true;
    this.successMessage = this.errorMessage = '';

    if (this.contactForm.invalid) {
      // Surfaces every field's error state, not only touched fields.
      this.contactForm.markAllAsTouched();
      return;
    }

    this.sending = true;

    // Keep the existing API destination and payload unchanged.
    this.http
      .post('/api/contact', this.contactForm.value)
      .pipe(
        finalize(() => {
          this.sending = false;
          this.cdr.markForCheck();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.successMessage = '🎉 Thanks! Your message was sent.';
          this.contactForm.reset();
          this.submitted = false;
        },
        error: () => {
          this.errorMessage =
            '⚠️ Sorry—something went wrong. Please try again later.';
        },
      });
  }

  /** Load the same Mosai Canvas social and streaming URLs used on Home. */
  private loadLinks(): void {
    this.bandService
      .getBandBySlug(this.homepageBandSlug)
      .pipe(
        switchMap((band) =>
          band?._id
            ? forkJoin({
                social: this.bandLinksService
                  .getSocialLinksByBandId(band._id)
                  .pipe(catchError(() => of(undefined))),
                streaming: this.bandLinksService
                  .getStreamingLinksByBandId(band._id)
                  .pipe(catchError(() => of(undefined))),
              })
            : EMPTY,
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ social, streaming }) => {
          this.socialLinks = social;
          this.streamingLinks = streaming;
          this.cdr.markForCheck();
        },
        // A failed lookup should never break the contact form.
        error: () => undefined,
      });
  }

  /** Shorthand for template access. */
  get f() {
    return this.contactForm.controls;
  }
}