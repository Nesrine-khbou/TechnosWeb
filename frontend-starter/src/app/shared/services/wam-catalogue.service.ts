import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';
import { PRO54_DESCRIPTOR } from '../data/pro54-preset';
import { parseWamCatalogue, WamPreset } from '../models/wam-catalogue.model';

@Injectable({ providedIn: 'root' })
export class WamCatalogueService {
  private readonly http = inject(HttpClient);
  private readonly catalogueUrl = '/api/catalogue';

  load() {
    return this.http.get<unknown>(this.catalogueUrl, { observe: 'response' }).pipe(
      map((response) => {
        if (!response.ok || response.body === null) {
          throw new Error(`Le chargement du catalogue a échoué (HTTP ${response.status}).`);
        }
        const presets = parseWamCatalogue(response.body).filter((preset) => preset.title !== 'Pro54');
        const pro54 = parseWamCatalogue({ Pro54: PRO54_DESCRIPTOR })[0];
        return [pro54, ...presets];
      }),
    );
  }
}
