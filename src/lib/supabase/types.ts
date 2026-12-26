export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      aliments: {
        Row: {
          acides_gras_satures_100g: number | null
          categorie: string | null
          created_at: string
          fibres_100g: number | null
          glucides_100g: number
          id: string
          kcal_100g: number
          lipides_100g: number
          nom: string
          poids_unite_g: number | null
          proteines_100g: number
          sel_100g: number | null
          sucres_100g: number | null
          unite: Database["public"]["Enums"]["unite_mesure"]
          updated_at: string
        }
        Insert: {
          acides_gras_satures_100g?: number | null
          categorie?: string | null
          created_at?: string
          fibres_100g?: number | null
          glucides_100g?: number
          id?: string
          kcal_100g: number
          lipides_100g?: number
          nom: string
          poids_unite_g?: number | null
          proteines_100g?: number
          sel_100g?: number | null
          sucres_100g?: number | null
          unite?: Database["public"]["Enums"]["unite_mesure"]
          updated_at?: string
        }
        Update: {
          acides_gras_satures_100g?: number | null
          categorie?: string | null
          created_at?: string
          fibres_100g?: number | null
          glucides_100g?: number
          id?: string
          kcal_100g?: number
          lipides_100g?: number
          nom?: string
          poids_unite_g?: number | null
          proteines_100g?: number
          sel_100g?: number | null
          sucres_100g?: number | null
          unite?: Database["public"]["Enums"]["unite_mesure"]
          updated_at?: string
        }
        Relationships: []
      }
      captures: {
        Row: {
          analyse_demandee_le: string | null
          classee_le: string | null
          created_at: string
          etat_analyse: string
          id: string
          photo_gardee: Json | null
          photo_path: string | null
          propositions: Json
          revision: number
          texte: string
        }
        Insert: {
          analyse_demandee_le?: string | null
          classee_le?: string | null
          created_at?: string
          etat_analyse?: string
          id?: string
          photo_gardee?: Json | null
          photo_path?: string | null
          propositions?: Json
          revision?: number
          texte: string
        }
        Update: {
          analyse_demandee_le?: string | null
          classee_le?: string | null
          created_at?: string
          etat_analyse?: string
          id?: string
          photo_gardee?: Json | null
          photo_path?: string | null
          propositions?: Json
          revision?: number
          texte?: string
        }
        Relationships: []
      }
      collection_items: {
        Row: {
          collection_id: string
          created_at: string
          description: string | null
          id: string
          ordre: number
          thumbnail_url: string | null
          titre: string | null
          type: string
          updated_at: string
          url: string
        }
        Insert: {
          collection_id: string
          created_at?: string
          description?: string | null
          id?: string
          ordre?: number
          thumbnail_url?: string | null
          titre?: string | null
          type?: string
          updated_at?: string
          url: string
        }
        Update: {
          collection_id?: string
          created_at?: string
          description?: string | null
          id?: string
          ordre?: number
          thumbnail_url?: string | null
          titre?: string | null
          type?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_items_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      collections: {
        Row: {
          created_at: string
          id: string
          nom: string
          ordre: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          nom: string
          ordre?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          nom?: string
          ordre?: number
          updated_at?: string
        }
        Relationships: []
      }
      contacts: {
        Row: {
          adresse: string | null
          created_at: string
          email: string | null
          id: string
          nom: string
          note: string | null
          role: string | null
          telephone: string | null
          updated_at: string
          ville: string | null
        }
        Insert: {
          adresse?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nom: string
          note?: string | null
          role?: string | null
          telephone?: string | null
          updated_at?: string
          ville?: string | null
        }
        Update: {
          adresse?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nom?: string
          note?: string | null
          role?: string | null
          telephone?: string | null
          updated_at?: string
          ville?: string | null
        }
        Relationships: []
      }
      courses_items: {
        Row: {
          coche: boolean
          created_at: string
          id: string
          libelle: string
          termine_le: string | null
          updated_at: string
        }
        Insert: {
          coche?: boolean
          created_at?: string
          id?: string
          libelle: string
          termine_le?: string | null
          updated_at?: string
        }
        Update: {
          coche?: boolean
          created_at?: string
          id?: string
          libelle?: string
          termine_le?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      document_fichiers: {
        Row: {
          apercu_url: string | null
          created_at: string
          document_id: string
          empreinte: string | null
          fichier_type: string
          id: string
          ordre: number
          role: string | null
          url: string
        }
        Insert: {
          apercu_url?: string | null
          created_at?: string
          document_id: string
          empreinte?: string | null
          fichier_type: string
          id?: string
          ordre?: number
          role?: string | null
          url: string
        }
        Update: {
          apercu_url?: string | null
          created_at?: string
          document_id?: string
          empreinte?: string | null
          fichier_type?: string
          id?: string
          ordre?: number
          role?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_fichiers_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          categorie: string | null
          created_at: string
          en_vrac: boolean
          id: string
          nom: string
          notes: string | null
          updated_at: string
        }
        Insert: {
          categorie?: string | null
          created_at?: string
          en_vrac?: boolean
          id?: string
          nom: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          categorie?: string | null
          created_at?: string
          en_vrac?: boolean
          id?: string
          nom?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      documents_categories: {
        Row: {
          created_at: string
          id: string
          nom: string
        }
        Insert: {
          created_at?: string
          id?: string
          nom: string
        }
        Update: {
          created_at?: string
          id?: string
          nom?: string
        }
        Relationships: []
      }
      documents_fiches: {
        Row: {
          contenu: string
          document_id: string
          signature: string
          updated_at: string
        }
        Insert: {
          contenu: string
          document_id: string
          signature: string
          updated_at?: string
        }
        Update: {
          contenu?: string
          document_id?: string
          signature?: string
          updated_at?: string
        }
        Relationships: []
      }
      documents_descriptions: {
        Row: {
          contenu: Json
          document_id: string
          signature: string
          updated_at: string
        }
        Insert: {
          contenu: Json
          document_id: string
          signature: string
          updated_at?: string
        }
        Update: {
          contenu?: Json
          document_id?: string
          signature?: string
          updated_at?: string
        }
        Relationships: []
      }
      documents_dossiers: {
        Row: {
          document_id: string
          dossier_id: string
        }
        Insert: {
          document_id: string
          dossier_id: string
        }
        Update: {
          document_id?: string
          dossier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_dossiers_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_dossiers_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      dossiers: {
        Row: {
          created_at: string
          id: string
          nom: string
          parent_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          nom: string
          parent_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          nom?: string
          parent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dossiers_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      evenements: {
        Row: {
          created_at: string
          date: string
          rappel_minutes: number | null
          rappel_occurrence_envoyee: string | null
          recurrence_fin: string | null
          recurrence_frequence: Database["public"]["Enums"]["frequence_recurrence"] | null
          toute_la_journee: boolean
          heure: string
          heure_fin: string
          id: string
          notes: string | null
          titre: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          date: string
          rappel_minutes?: number | null
          rappel_occurrence_envoyee?: string | null
          recurrence_fin?: string | null
          recurrence_frequence?: Database["public"]["Enums"]["frequence_recurrence"] | null
          toute_la_journee?: boolean
          heure: string
          heure_fin: string
          id?: string
          notes?: string | null
          titre: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          rappel_minutes?: number | null
          rappel_occurrence_envoyee?: string | null
          recurrence_fin?: string | null
          recurrence_frequence?: Database["public"]["Enums"]["frequence_recurrence"] | null
          toute_la_journee?: boolean
          heure?: string
          heure_fin?: string
          id?: string
          notes?: string | null
          titre?: string
          updated_at?: string
        }
        Relationships: []
      }
      films_plateformes: {
        Row: {
          created_at: string
          fournisseur_id: number
          logo: string | null
          nom: string
        }
        Insert: {
          created_at?: string
          fournisseur_id: number
          logo?: string | null
          nom: string
        }
        Update: {
          created_at?: string
          fournisseur_id?: number
          logo?: string | null
          nom?: string
        }
        Relationships: []
      }
      films_watchlist: {
        Row: {
          affiche: string | null
          annee: number | null
          created_at: string
          genres: number[] | null
          media: string
          note: number | null
          statut: string
          titre: string
          tmdb_id: number
          vu_le: string | null
        }
        Insert: {
          affiche?: string | null
          annee?: number | null
          created_at?: string
          genres?: number[] | null
          media?: string
          note?: number | null
          statut?: string
          titre: string
          tmdb_id: number
          vu_le?: string | null
        }
        Update: {
          affiche?: string | null
          annee?: number | null
          created_at?: string
          genres?: number[] | null
          media?: string
          note?: number | null
          statut?: string
          titre?: string
          tmdb_id?: number
          vu_le?: string | null
        }
        Relationships: []
      }
      habitude_entries: {
        Row: {
          created_at: string
          date: string
          habitude_id: string
          id: string
          valeur: number
        }
        Insert: {
          created_at?: string
          date: string
          habitude_id: string
          id?: string
          valeur?: number
        }
        Update: {
          created_at?: string
          date?: string
          habitude_id?: string
          id?: string
          valeur?: number
        }
        Relationships: [
          {
            foreignKeyName: "habitude_entries_habitude_id_fkey"
            columns: ["habitude_id"]
            isOneToOne: false
            referencedRelation: "habitudes"
            referencedColumns: ["id"]
          },
        ]
      }
      feuilles_vidage: {
        Row: {
          apercu_path: string | null
          created_at: string
          hauteur: number
          jour: string
          traits: Json
          transcription: string | null
          transcription_modifiee: boolean
          trie_le: string | null
          updated_at: string
        }
        Insert: {
          apercu_path?: string | null
          created_at?: string
          hauteur?: number
          jour: string
          traits?: Json
          transcription?: string | null
          transcription_modifiee?: boolean
          trie_le?: string | null
          updated_at?: string
        }
        Update: {
          apercu_path?: string | null
          created_at?: string
          hauteur?: number
          jour?: string
          traits?: Json
          transcription?: string | null
          transcription_modifiee?: boolean
          trie_le?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      habitudes: {
        Row: {
          actif: boolean
          archivee_le: string | null
          created_at: string
          frequence_hebdo: number | null
          icone: string | null
          id: string
          nom: string
          ordre: number
          type: Database["public"]["Enums"]["habitude_type"]
          unite: string | null
          updated_at: string
          valeur_cible: number | null
        }
        Insert: {
          actif?: boolean
          archivee_le?: string | null
          created_at?: string
          frequence_hebdo?: number | null
          icone?: string | null
          id?: string
          nom: string
          ordre?: number
          type?: Database["public"]["Enums"]["habitude_type"]
          unite?: string | null
          updated_at?: string
          valeur_cible?: number | null
        }
        Update: {
          actif?: boolean
          archivee_le?: string | null
          created_at?: string
          frequence_hebdo?: number | null
          icone?: string | null
          id?: string
          nom?: string
          ordre?: number
          type?: Database["public"]["Enums"]["habitude_type"]
          unite?: string | null
          updated_at?: string
          valeur_cible?: number | null
        }
        Relationships: []
      }
      horaires_travail_creneaux: {
        Row: {
          frequence: string
          heure_debut: string
          heure_fin: string
          id: number
          jour_semaine: number
          semaine_reference: string | null
          updated_at: string
        }
        Insert: {
          frequence?: string
          heure_debut: string
          heure_fin: string
          id?: never
          jour_semaine: number
          semaine_reference?: string | null
          updated_at?: string
        }
        Update: {
          frequence?: string
          heure_debut?: string
          heure_fin?: string
          id?: never
          jour_semaine?: number
          semaine_reference?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      horaires_travail_exceptions: {
        Row: {
          date: string
          heure_debut: string
          heure_fin: string
          id: number
          updated_at: string
        }
        Insert: {
          date: string
          heure_debut: string
          heure_fin: string
          id?: never
          updated_at?: string
        }
        Update: {
          date?: string
          heure_debut?: string
          heure_fin?: string
          id?: never
          updated_at?: string
        }
        Relationships: []
      }
      memo_fiches: {
        Row: {
          a_verifier: boolean
          categorie: string
          concentrations: Json
          contenu: string
          created_at: string
          id: string
          lignes: Json
          marque: string
          questions: Json
          source_libelle: string
          source_url: string
          titre: string
          updated_at: string
        }
        Insert: {
          a_verifier?: boolean
          categorie?: string
          concentrations?: Json
          contenu?: string
          created_at?: string
          id?: string
          lignes?: Json
          marque?: string
          questions?: Json
          source_libelle?: string
          source_url?: string
          titre: string
          updated_at?: string
        }
        Update: {
          a_verifier?: boolean
          categorie?: string
          concentrations?: Json
          contenu?: string
          created_at?: string
          id?: string
          lignes?: Json
          marque?: string
          questions?: Json
          source_libelle?: string
          source_url?: string
          titre?: string
          updated_at?: string
        }
        Relationships: []
      }
      memo_revisions: {
        Row: {
          cle: string
          dernier_passage: string | null
          echeance: string
          facilite: number
          fiche_id: string
          intervalle_jours: number
          repetitions: number
          reponse: string
        }
        Insert: {
          cle: string
          dernier_passage?: string | null
          echeance?: string
          facilite?: number
          fiche_id: string
          intervalle_jours?: number
          repetitions?: number
          reponse: string
        }
        Update: {
          cle?: string
          dernier_passage?: string | null
          echeance?: string
          facilite?: number
          fiche_id?: string
          intervalle_jours?: number
          repetitions?: number
          reponse?: string
        }
        Relationships: [
          {
            foreignKeyName: "memo_revisions_fiche_id_fkey"
            columns: ["fiche_id"]
            isOneToOne: false
            referencedRelation: "memo_fiches"
            referencedColumns: ["id"]
          },
        ]
      }
      menus_repas: {
        Row: {
          aliment_id: string | null
          created_at: string
          date: string
          id: string
          journal_repas_id: string | null
          mange: boolean
          moment: Database["public"]["Enums"]["moment_repas"]
          quantite: number
          recette_id: string | null
        }
        Insert: {
          aliment_id?: string | null
          created_at?: string
          date: string
          id?: string
          journal_repas_id?: string | null
          mange?: boolean
          moment: Database["public"]["Enums"]["moment_repas"]
          quantite: number
          recette_id?: string | null
        }
        Update: {
          aliment_id?: string | null
          created_at?: string
          date?: string
          id?: string
          journal_repas_id?: string | null
          mange?: boolean
          moment?: Database["public"]["Enums"]["moment_repas"]
          quantite?: number
          recette_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "menus_repas_aliment_id_fkey"
            columns: ["aliment_id"]
            isOneToOne: false
            referencedRelation: "aliments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menus_repas_journal_repas_id_fkey"
            columns: ["journal_repas_id"]
            isOneToOne: false
            referencedRelation: "journal_repas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menus_repas_recette_id_fkey"
            columns: ["recette_id"]
            isOneToOne: false
            referencedRelation: "recettes"
            referencedColumns: ["id"]
          },
        ]
      }
      mesures_corps: {
        Row: {
          created_at: string
          date: string
          poids_kg: number | null
          tour_taille_cm: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          date: string
          poids_kg?: number | null
          tour_taille_cm?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          poids_kg?: number | null
          tour_taille_cm?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      jours_feries: {
        Row: {
          created_at: string
          date: string
          nom: string
        }
        Insert: {
          created_at?: string
          date: string
          nom: string
        }
        Update: {
          created_at?: string
          date?: string
          nom?: string
        }
        Relationships: []
      }
      jours_libres: {
        Row: {
          created_at: string
          date: string
        }
        Insert: {
          created_at?: string
          date: string
        }
        Update: {
          created_at?: string
          date?: string
        }
        Relationships: []
      }
      jours_entrainement: {
        Row: {
          date: string
          entraine: boolean
          updated_at: string
        }
        Insert: {
          date: string
          entraine?: boolean
          updated_at?: string
        }
        Update: {
          date?: string
          entraine?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      journal_repas: {
        Row: {
          aliment_id: string | null
          created_at: string
          date: string
          id: string
          moment: Database["public"]["Enums"]["moment_repas"]
          quantite: number
          recette_id: string | null
        }
        Insert: {
          aliment_id?: string | null
          created_at?: string
          date?: string
          id?: string
          moment: Database["public"]["Enums"]["moment_repas"]
          quantite: number
          recette_id?: string | null
        }
        Update: {
          aliment_id?: string | null
          created_at?: string
          date?: string
          id?: string
          moment?: Database["public"]["Enums"]["moment_repas"]
          quantite?: number
          recette_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_repas_aliment_id_fkey"
            columns: ["aliment_id"]
            isOneToOne: false
            referencedRelation: "aliments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_repas_recette_id_fkey"
            columns: ["recette_id"]
            isOneToOne: false
            referencedRelation: "recettes"
            referencedColumns: ["id"]
          },
        ]
      }
      listes_taches: {
        Row: {
          couleur: string | null
          created_at: string
          id: string
          nom: string
          ordre: number
          updated_at: string
        }
        Insert: {
          couleur?: string | null
          created_at?: string
          id?: string
          nom: string
          ordre?: number
          updated_at?: string
        }
        Update: {
          couleur?: string | null
          created_at?: string
          id?: string
          nom?: string
          ordre?: number
          updated_at?: string
        }
        Relationships: []
      }
      note_items: {
        Row: {
          coche: boolean
          created_at: string
          id: string
          libelle: string
          note_id: string
          position: number
          termine_le: string | null
          updated_at: string
        }
        Insert: {
          coche?: boolean
          created_at?: string
          id?: string
          libelle: string
          note_id: string
          position?: number
          termine_le?: string | null
          updated_at?: string
        }
        Update: {
          coche?: boolean
          created_at?: string
          id?: string
          libelle?: string
          note_id?: string
          position?: number
          termine_le?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "note_items_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          contenu: string
          couleur: string | null
          created_at: string
          epingle: boolean
          id: string
          titre: string
          type: Database["public"]["Enums"]["note_type"]
          updated_at: string
        }
        Insert: {
          contenu: string
          couleur?: string | null
          created_at?: string
          epingle?: boolean
          id?: string
          titre: string
          type?: Database["public"]["Enums"]["note_type"]
          updated_at?: string
        }
        Update: {
          contenu?: string
          couleur?: string | null
          created_at?: string
          epingle?: boolean
          id?: string
          titre?: string
          type?: Database["public"]["Enums"]["note_type"]
          updated_at?: string
        }
        Relationships: []
      }
      notes_tags: {
        Row: {
          note_id: string
          tag_id: string
        }
        Insert: {
          note_id: string
          tag_id: string
        }
        Update: {
          note_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_tags_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      objectifs_nutritionnels: {
        Row: {
          created_at: string
          glucides_cible_g: number
          id: string
          jour_type: string
          kcal_cible: number
          lipides_cible_g: number
          proteines_cible_g: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          glucides_cible_g?: number
          id?: string
          jour_type?: string
          kcal_cible: number
          lipides_cible_g?: number
          proteines_cible_g?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          glucides_cible_g?: number
          id?: string
          jour_type?: string
          kcal_cible?: number
          lipides_cible_g?: number
          proteines_cible_g?: number
          updated_at?: string
        }
        Relationships: []
      }
      preferences_navigation: {
        Row: {
          id: number
          modules_barre_basse: string[]
          ordre_grille_plus: string[]
          updated_at: string
        }
        Insert: {
          id?: number
          modules_barre_basse?: string[]
          ordre_grille_plus?: string[]
          updated_at?: string
        }
        Update: {
          id?: number
          modules_barre_basse?: string[]
          ordre_grille_plus?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
        }
        Relationships: []
      }
      rappels_repos: {
        Row: {
          corps: string
          envoye: boolean
          fin_a: string
          id: string
          titre: string
          updated_at: string
          url: string
        }
        Insert: {
          corps?: string
          envoye?: boolean
          fin_a: string
          id?: string
          titre?: string
          updated_at?: string
          url?: string
        }
        Update: {
          corps?: string
          envoye?: boolean
          fin_a?: string
          id?: string
          titre?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      recette_etapes: {
        Row: {
          astuce: string | null
          consigne: string
          created_at: string
          id: string
          ordre: number
          recette_id: string
          titre: string | null
          updated_at: string
        }
        Insert: {
          astuce?: string | null
          consigne: string
          created_at?: string
          id?: string
          ordre: number
          recette_id: string
          titre?: string | null
          updated_at?: string
        }
        Update: {
          astuce?: string | null
          consigne?: string
          created_at?: string
          id?: string
          ordre?: number
          recette_id?: string
          titre?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recette_etapes_recette_id_fkey"
            columns: ["recette_id"]
            isOneToOne: false
            referencedRelation: "recettes"
            referencedColumns: ["id"]
          },
        ]
      }
      recette_ingredients: {
        Row: {
          aliment_id: string
          id: string
          quantite: number
          recette_id: string
          unite: Database["public"]["Enums"]["unite_mesure"]
        }
        Insert: {
          aliment_id: string
          id?: string
          quantite: number
          recette_id: string
          unite: Database["public"]["Enums"]["unite_mesure"]
        }
        Update: {
          aliment_id?: string
          id?: string
          quantite?: number
          recette_id?: string
          unite?: Database["public"]["Enums"]["unite_mesure"]
        }
        Relationships: [
          {
            foreignKeyName: "recette_ingredients_aliment_id_fkey"
            columns: ["aliment_id"]
            isOneToOne: false
            referencedRelation: "aliments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recette_ingredients_recette_id_fkey"
            columns: ["recette_id"]
            isOneToOne: false
            referencedRelation: "recettes"
            referencedColumns: ["id"]
          },
        ]
      }
      recette_ingredients_libres: {
        Row: {
          created_at: string
          id: string
          nom: string
          ordre: number
          quantite: string | null
          recette_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          nom: string
          ordre?: number
          quantite?: string | null
          recette_id: string
        }
        Update: {
          created_at?: string
          id?: string
          nom?: string
          ordre?: number
          quantite?: string | null
          recette_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recette_ingredients_libres_recette_id_fkey"
            columns: ["recette_id"]
            isOneToOne: false
            referencedRelation: "recettes"
            referencedColumns: ["id"]
          },
        ]
      }
      recettes: {
        Row: {
          created_at: string
          description: string | null
          fibres_100g: number | null
          fibres_portion: number | null
          glucides_100g: number | null
          glucides_portion: number | null
          id: string
          kcal_100g: number | null
          kcal_portion: number | null
          lipides_100g: number | null
          lipides_portion: number | null
          nom: string
          portions: number
          proteines_100g: number | null
          proteines_portion: number | null
          satures_100g: number | null
          satures_portion: number | null
          sel_100g: number | null
          sel_portion: number | null
          source: Database["public"]["Enums"]["recette_source"]
          sucres_100g: number | null
          sucres_portion: number | null
          temps_prepa_min: number | null
          updated_at: string
          ustensiles: string[] | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          fibres_100g?: number | null
          fibres_portion?: number | null
          glucides_100g?: number | null
          glucides_portion?: number | null
          id?: string
          kcal_100g?: number | null
          kcal_portion?: number | null
          lipides_100g?: number | null
          lipides_portion?: number | null
          nom: string
          portions?: number
          proteines_100g?: number | null
          proteines_portion?: number | null
          satures_100g?: number | null
          satures_portion?: number | null
          sel_100g?: number | null
          sel_portion?: number | null
          source?: Database["public"]["Enums"]["recette_source"]
          sucres_100g?: number | null
          sucres_portion?: number | null
          temps_prepa_min?: number | null
          updated_at?: string
          ustensiles?: string[] | null
        }
        Update: {
          created_at?: string
          description?: string | null
          fibres_100g?: number | null
          fibres_portion?: number | null
          glucides_100g?: number | null
          glucides_portion?: number | null
          id?: string
          kcal_100g?: number | null
          kcal_portion?: number | null
          lipides_100g?: number | null
          lipides_portion?: number | null
          nom?: string
          portions?: number
          proteines_100g?: number | null
          proteines_portion?: number | null
          satures_100g?: number | null
          satures_portion?: number | null
          sel_100g?: number | null
          sel_portion?: number | null
          source?: Database["public"]["Enums"]["recette_source"]
          sucres_100g?: number | null
          sucres_portion?: number | null
          temps_prepa_min?: number | null
          updated_at?: string
          ustensiles?: string[] | null
        }
        Relationships: []
      }
      entrainement_exercices: {
        Row: {
          created_at: string
          entrainement_id: string
          exercice_id: string
          id: string
          ordre: number
          repos_s: number | null
        }
        Insert: {
          created_at?: string
          entrainement_id: string
          exercice_id: string
          id?: string
          ordre?: number
          repos_s?: number | null
        }
        Update: {
          created_at?: string
          entrainement_id?: string
          exercice_id?: string
          id?: string
          ordre?: number
          repos_s?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "entrainement_exercices_entrainement_id_fkey"
            columns: ["entrainement_id"]
            isOneToOne: false
            referencedRelation: "entrainements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entrainement_exercices_exercice_id_fkey"
            columns: ["exercice_id"]
            isOneToOne: false
            referencedRelation: "exercices"
            referencedColumns: ["id"]
          },
        ]
      }
      entrainement_series: {
        Row: {
          created_at: string
          distance_m: number | null
          vitesse_kmh: number | null
          duree_s: number | null
          entrainement_exercice_id: string
          id: string
          ordre: number
          poids_kg: number | null
          reps: number | null
          type_serie: string
        }
        Insert: {
          created_at?: string
          distance_m?: number | null
          vitesse_kmh?: number | null
          duree_s?: number | null
          entrainement_exercice_id: string
          id?: string
          ordre?: number
          poids_kg?: number | null
          reps?: number | null
          type_serie?: string
        }
        Update: {
          created_at?: string
          distance_m?: number | null
          vitesse_kmh?: number | null
          duree_s?: number | null
          entrainement_exercice_id?: string
          id?: string
          ordre?: number
          poids_kg?: number | null
          reps?: number | null
          type_serie?: string
        }
        Relationships: [
          {
            foreignKeyName: "entrainement_series_entrainement_exercice_id_fkey"
            columns: ["entrainement_exercice_id"]
            isOneToOne: false
            referencedRelation: "entrainement_exercices"
            referencedColumns: ["id"]
          },
        ]
      }
      entrainements: {
        Row: {
          created_at: string
          date: string
          debut_at: string
          duree_s: number
          fin_at: string
          id: string
          routine_id: string | null
          titre: string
          type_seance: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          date: string
          debut_at: string
          duree_s: number
          fin_at: string
          id?: string
          routine_id?: string | null
          titre?: string
          type_seance?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          debut_at?: string
          duree_s?: number
          fin_at?: string
          id?: string
          routine_id?: string | null
          titre?: string
          type_seance?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entrainements_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "routines"
            referencedColumns: ["id"]
          },
        ]
      }
      exercices: {
        Row: {
          animation: string | null
          created_at: string
          id: string
          materiel: string | null
          mode_saisie: string
          muscle_principal: string
          muscles_secondaires: string[]
          nom: string
          repos_defaut_s: number | null
          updated_at: string
        }
        Insert: {
          animation?: string | null
          created_at?: string
          id?: string
          materiel?: string | null
          mode_saisie?: string
          muscle_principal: string
          muscles_secondaires?: string[]
          nom: string
          repos_defaut_s?: number | null
          updated_at?: string
        }
        Update: {
          animation?: string | null
          created_at?: string
          id?: string
          materiel?: string | null
          mode_saisie?: string
          muscle_principal?: string
          muscles_secondaires?: string[]
          nom?: string
          repos_defaut_s?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      routine_dossiers: {
        Row: {
          created_at: string
          id: string
          nom: string
          ordre: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          nom: string
          ordre?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          nom?: string
          ordre?: number
          updated_at?: string
        }
        Relationships: []
      }
      routine_exercices: {
        Row: {
          created_at: string
          exercice_id: string
          id: string
          ordre: number
          repos_s: number | null
          routine_id: string
        }
        Insert: {
          created_at?: string
          exercice_id: string
          id?: string
          ordre?: number
          repos_s?: number | null
          routine_id: string
        }
        Update: {
          created_at?: string
          exercice_id?: string
          id?: string
          ordre?: number
          repos_s?: number | null
          routine_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "routine_exercices_exercice_id_fkey"
            columns: ["exercice_id"]
            isOneToOne: false
            referencedRelation: "exercices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routine_exercices_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "routines"
            referencedColumns: ["id"]
          },
        ]
      }
      routine_series: {
        Row: {
          created_at: string
          distance_m: number | null
          vitesse_kmh: number | null
          duree_s: number | null
          id: string
          ordre: number
          poids_kg: number | null
          reps: number | null
          routine_exercice_id: string
          type_serie: string
        }
        Insert: {
          created_at?: string
          distance_m?: number | null
          vitesse_kmh?: number | null
          duree_s?: number | null
          id?: string
          ordre?: number
          poids_kg?: number | null
          reps?: number | null
          routine_exercice_id: string
          type_serie?: string
        }
        Update: {
          created_at?: string
          distance_m?: number | null
          vitesse_kmh?: number | null
          duree_s?: number | null
          id?: string
          ordre?: number
          poids_kg?: number | null
          reps?: number | null
          routine_exercice_id?: string
          type_serie?: string
        }
        Relationships: [
          {
            foreignKeyName: "routine_series_routine_exercice_id_fkey"
            columns: ["routine_exercice_id"]
            isOneToOne: false
            referencedRelation: "routine_exercices"
            referencedColumns: ["id"]
          },
        ]
      }
      routines: {
        Row: {
          created_at: string
          dossier_id: string | null
          id: string
          nom: string
          ordre: number
          type_seance: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          dossier_id?: string | null
          id?: string
          nom: string
          ordre?: number
          type_seance?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          dossier_id?: string | null
          id?: string
          nom?: string
          ordre?: number
          type_seance?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "routines_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "routine_dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      reglages_briefing: {
        Row: {
          actif: boolean
          alerte_kcal_actif: boolean
          alerte_kcal_dernier_envoi: string | null
          dernier_envoi: string | null
          heure: string
          id: number
          rappel_saisie_actif: boolean
          rappel_saisie_dernier_envoi: string | null
          rappel_saisie_heure: string
          revue_actif: boolean
          revue_dernier_envoi: string | null
          revue_heure: string
          revue_jour: number
          updated_at: string
          vidage_actif: boolean
          vidage_dernier_envoi: string | null
          vidage_heure: string
        }
        Insert: {
          actif?: boolean
          alerte_kcal_actif?: boolean
          alerte_kcal_dernier_envoi?: string | null
          dernier_envoi?: string | null
          heure?: string
          id?: number
          rappel_saisie_actif?: boolean
          rappel_saisie_dernier_envoi?: string | null
          rappel_saisie_heure?: string
          revue_actif?: boolean
          revue_dernier_envoi?: string | null
          revue_heure?: string
          revue_jour?: number
          updated_at?: string
          vidage_actif?: boolean
          vidage_dernier_envoi?: string | null
          vidage_heure?: string
        }
        Update: {
          actif?: boolean
          alerte_kcal_actif?: boolean
          alerte_kcal_dernier_envoi?: string | null
          dernier_envoi?: string | null
          heure?: string
          id?: number
          rappel_saisie_actif?: boolean
          rappel_saisie_dernier_envoi?: string | null
          rappel_saisie_heure?: string
          revue_actif?: boolean
          revue_dernier_envoi?: string | null
          revue_heure?: string
          revue_jour?: number
          updated_at?: string
          vidage_actif?: boolean
          vidage_dernier_envoi?: string | null
          vidage_heure?: string
        }
        Relationships: []
      }
      reglages_nettoyage: {
        Row: {
          actif: boolean
          delai_jours: number
          derniere_execution: string | null
          id: number
          updated_at: string
        }
        Insert: {
          actif?: boolean
          delai_jours?: number
          derniere_execution?: string | null
          id?: number
          updated_at?: string
        }
        Update: {
          actif?: boolean
          delai_jours?: number
          derniere_execution?: string | null
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      skills_catalogue: {
        Row: {
          categorie: Database["public"]["Enums"]["categorie_skill"]
          created_at: string
          description: string
          exemples: string[]
          id: string
          nom: string
          ordre: number
        }
        Insert: {
          categorie: Database["public"]["Enums"]["categorie_skill"]
          created_at?: string
          description: string
          exemples?: string[]
          id?: string
          nom: string
          ordre?: number
        }
        Update: {
          categorie?: Database["public"]["Enums"]["categorie_skill"]
          created_at?: string
          description?: string
          exemples?: string[]
          id?: string
          nom?: string
          ordre?: number
        }
        Relationships: []
      }
      sous_taches: {
        Row: {
          created_at: string
          fait: boolean
          id: string
          ordre: number
          tache_id: string
          termine_le: string | null
          titre: string
        }
        Insert: {
          created_at?: string
          fait?: boolean
          id?: string
          ordre?: number
          tache_id: string
          termine_le?: string | null
          titre: string
        }
        Update: {
          created_at?: string
          fait?: boolean
          id?: string
          ordre?: number
          tache_id?: string
          termine_le?: string | null
          titre?: string
        }
        Relationships: [
          {
            foreignKeyName: "sous_taches_tache_id_fkey"
            columns: ["tache_id"]
            isOneToOne: false
            referencedRelation: "taches"
            referencedColumns: ["id"]
          },
        ]
      }
      tache_images: {
        Row: {
          created_at: string
          id: string
          ordre: number
          tache_id: string
          url: string
        }
        Insert: {
          created_at?: string
          id?: string
          ordre?: number
          tache_id: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          ordre?: number
          tache_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "tache_images_tache_id_fkey"
            columns: ["tache_id"]
            isOneToOne: false
            referencedRelation: "taches"
            referencedColumns: ["id"]
          },
        ]
      }
      taches: {
        Row: {
          created_at: string
          duree_minutes: number | null
          echeance: string | null
          fait: boolean
          heure: string | null
          heure_fin: string | null
          id: string
          liste_id: string
          note_id: string | null
          notes: string | null
          ordre: number
          priorite: Database["public"]["Enums"]["priorite_tache"]
          programme_jour: boolean
          rappel_envoye_le: string | null
          rappel_minutes: number | null
          rappel_reporte_jusqua: string | null
          recurrence_fin: string | null
          recurrence_frequence:
            | Database["public"]["Enums"]["frequence_recurrence"]
            | null
          recurrence_jour: number | null
          termine_le: string | null
          titre: string
          toute_la_journee: boolean
          updated_at: string
        }
        Insert: {
          created_at?: string
          duree_minutes?: number | null
          echeance?: string | null
          fait?: boolean
          heure?: string | null
          heure_fin?: string | null
          id?: string
          liste_id: string
          note_id?: string | null
          notes?: string | null
          ordre?: number
          priorite?: Database["public"]["Enums"]["priorite_tache"]
          programme_jour?: boolean
          rappel_envoye_le?: string | null
          rappel_minutes?: number | null
          rappel_reporte_jusqua?: string | null
          recurrence_fin?: string | null
          recurrence_frequence?:
            | Database["public"]["Enums"]["frequence_recurrence"]
            | null
          recurrence_jour?: number | null
          termine_le?: string | null
          titre: string
          toute_la_journee?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          duree_minutes?: number | null
          echeance?: string | null
          fait?: boolean
          heure?: string | null
          heure_fin?: string | null
          id?: string
          liste_id?: string
          note_id?: string | null
          notes?: string | null
          ordre?: number
          priorite?: Database["public"]["Enums"]["priorite_tache"]
          programme_jour?: boolean
          rappel_envoye_le?: string | null
          rappel_minutes?: number | null
          rappel_reporte_jusqua?: string | null
          recurrence_fin?: string | null
          recurrence_frequence?:
            | Database["public"]["Enums"]["frequence_recurrence"]
            | null
          recurrence_jour?: number | null
          termine_le?: string | null
          titre?: string
          toute_la_journee?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "taches_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taches_liste_id_fkey"
            columns: ["liste_id"]
            isOneToOne: false
            referencedRelation: "listes_taches"
            referencedColumns: ["id"]
          },
        ]
      }
      taches_tags: {
        Row: {
          tache_id: string
          tag_id: string
        }
        Insert: {
          tache_id: string
          tag_id: string
        }
        Update: {
          tache_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "taches_tags_tache_id_fkey"
            columns: ["tache_id"]
            isOneToOne: false
            referencedRelation: "taches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taches_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          couleur: string | null
          created_at: string
          id: string
          nom: string
        }
        Insert: {
          couleur?: string | null
          created_at?: string
          id?: string
          nom: string
        }
        Update: {
          couleur?: string | null
          created_at?: string
          id?: string
          nom?: string
        }
        Relationships: []
      }
      vinted_annonces: {
        Row: {
          categorie: string
          colis: string
          couleur: string
          created_at: string
          description: string
          etat: string
          hashtags: string[]
          id: string
          marque: string
          matiere: string
          prix: number | null
          statut: string
          taille: string
          titre: string
          updated_at: string
        }
        Insert: {
          categorie?: string
          colis?: string
          couleur?: string
          created_at?: string
          description?: string
          etat?: string
          hashtags?: string[]
          id?: string
          marque?: string
          matiere?: string
          prix?: number | null
          statut?: string
          taille?: string
          titre?: string
          updated_at?: string
        }
        Update: {
          categorie?: string
          colis?: string
          couleur?: string
          created_at?: string
          description?: string
          etat?: string
          hashtags?: string[]
          id?: string
          marque?: string
          matiere?: string
          prix?: number | null
          statut?: string
          taille?: string
          titre?: string
          updated_at?: string
        }
        Relationships: []
      }
      vinted_photos: {
        Row: {
          annonce_id: string
          created_at: string
          id: string
          ordre: number
          url: string
        }
        Insert: {
          annonce_id: string
          created_at?: string
          id?: string
          ordre?: number
          url: string
        }
        Update: {
          annonce_id?: string
          created_at?: string
          id?: string
          ordre?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "vinted_photos_annonce_id_fkey"
            columns: ["annonce_id"]
            isOneToOne: false
            referencedRelation: "vinted_annonces"
            referencedColumns: ["id"]
          },
        ]
      }
      vinted_reglages: {
        Row: {
          colis_defaut: string
          hashtags_communs: string[]
          hashtags_par_categorie: Json
          id: boolean
          signature: string
          updated_at: string
        }
        Insert: {
          colis_defaut?: string
          hashtags_communs?: string[]
          hashtags_par_categorie?: Json
          id?: boolean
          signature?: string
          updated_at?: string
        }
        Update: {
          colis_defaut?: string
          hashtags_communs?: string[]
          hashtags_par_categorie?: Json
          id?: boolean
          signature?: string
          updated_at?: string
        }
        Relationships: []
      }
      officine_ecritures: {
        Row: {
          compte: string
          credit_cts: number
          date: string
          debit_cts: number
          id: number
          journal: string
          libelle: string
          partie_id: string
          piece: string
          semaine: number
        }
        Insert: {
          compte: string
          credit_cts?: number
          date: string
          debit_cts?: number
          id?: number
          journal: string
          libelle: string
          partie_id: string
          piece: string
          semaine: number
        }
        Update: {
          compte?: string
          credit_cts?: number
          date?: string
          debit_cts?: number
          id?: number
          journal?: string
          libelle?: string
          partie_id?: string
          piece?: string
          semaine?: number
        }
        Relationships: []
      }
      officine_etats: {
        Row: {
          etat: Json
          partie_id: string
          semaine: number
        }
        Insert: {
          etat: Json
          partie_id: string
          semaine: number
        }
        Update: {
          etat?: Json
          partie_id?: string
          semaine?: number
        }
        Relationships: []
      }
      officine_parties: {
        Row: {
          created_at: string
          date_debut: string
          graine: number
          id: string
          nom: string
          parent_id: string | null
          semaine: number
          typologie: string
          updated_at: string
          version_moteur: number
        }
        Insert: {
          created_at?: string
          date_debut: string
          graine: number
          id?: string
          nom: string
          parent_id?: string | null
          semaine?: number
          typologie: string
          updated_at?: string
          version_moteur?: number
        }
        Update: {
          created_at?: string
          date_debut?: string
          graine?: number
          id?: string
          nom?: string
          parent_id?: string | null
          semaine?: number
          typologie?: string
          updated_at?: string
          version_moteur?: number
        }
        Relationships: []
      }
      officine_rapports: {
        Row: {
          partie_id: string
          rapport: Json
          semaine: number
        }
        Insert: {
          partie_id: string
          rapport: Json
          semaine: number
        }
        Update: {
          partie_id?: string
          rapport?: Json
          semaine?: number
        }
        Relationships: []
      }
      officine_catalogue_meta: {
        Row: {
          date_bdpm: string
          id: number
          import_id: string
          importe_le: string
          nb_produits: number
          nb_rejets: number
          source_poids: string
          taille_selection: number
        }
        Insert: {
          date_bdpm: string
          id?: number
          import_id: string
          importe_le?: string
          nb_produits: number
          nb_rejets: number
          source_poids: string
          taille_selection: number
        }
        Update: {
          date_bdpm?: string
          id?: number
          import_id?: string
          importe_le?: string
          nb_produits?: number
          nb_rejets?: number
          source_poids?: string
          taille_selection?: number
        }
        Relationships: []
      }
      officine_catalogue_produits: {
        Row: {
          categorie_remise: string
          cip13: string
          cis: string
          created_at: string
          denomination: string
          ecart_prix_cts: number
          groupe_generique: string | null
          honoraire_cts: number
          import_id: string
          libelle: string
          pfht_cts: number
          poids_demande: number
          prix_medicament_cts: number
          prix_public_cts: number
          rupture: string | null
          source_poids: string
          taux_remboursement: number | null
          titulaire: string | null
          type_generique: string | null
          updated_at: string
        }
        Insert: {
          categorie_remise: string
          cip13: string
          cis: string
          created_at?: string
          denomination: string
          ecart_prix_cts?: number
          groupe_generique?: string | null
          honoraire_cts: number
          import_id: string
          libelle: string
          pfht_cts: number
          poids_demande?: number
          prix_medicament_cts: number
          prix_public_cts: number
          rupture?: string | null
          source_poids: string
          taux_remboursement?: number | null
          titulaire?: string | null
          type_generique?: string | null
          updated_at?: string
        }
        Update: {
          categorie_remise?: string
          cip13?: string
          cis?: string
          created_at?: string
          denomination?: string
          ecart_prix_cts?: number
          groupe_generique?: string | null
          honoraire_cts?: number
          import_id?: string
          libelle?: string
          pfht_cts?: number
          poids_demande?: number
          prix_medicament_cts?: number
          prix_public_cts?: number
          rupture?: string | null
          source_poids?: string
          taux_remboursement?: number | null
          titulaire?: string | null
          type_generique?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      wishlist_items: {
        Row: {
          created_at: string
          etiquettes: string[]
          id: string
          image_url: string | null
          nom: string
          pour: string | null
          prix_estime: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          etiquettes?: string[]
          id?: string
          image_url?: string | null
          nom: string
          pour?: string | null
          prix_estime?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          etiquettes?: string[]
          id?: string
          image_url?: string | null
          nom?: string
          pour?: string | null
          prix_estime?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      vidage_passkey: {
        Row: {
          counter: number
          created_at: string
          credential_id: string
          id: number
          public_key: string
          transports: string[] | null
        }
        Insert: {
          counter?: number
          created_at?: string
          credential_id: string
          id?: number
          public_key: string
          transports?: string[] | null
        }
        Update: {
          counter?: number
          created_at?: string
          credential_id?: string
          id?: number
          public_key?: string
          transports?: string[] | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      officine_avancer_semaine: {
        Args: { p_partie: string; p_semaine_attendue: number; p_etat: Json; p_rapport: Json; p_ecritures: Json }
        Returns: undefined
      }
      officine_creer_partie: {
        Args: { p_nom: string; p_typologie: string; p_graine: number; p_date_debut: string; p_etat: Json; p_ecritures: Json }
        Returns: string
      }
      officine_forker_partie: {
        Args: { p_source: string; p_semaine: number; p_nom: string }
        Returns: string
      }
      officine_revenir_semaine: {
        Args: { p_partie: string; p_semaine: number }
        Returns: undefined
      }
    }
    Enums: {
      categorie_skill:
        | "dev"
        | "design"
        | "produit"
        | "livraison"
        | "contenu"
        | "langages"
        | "orchestration"
        | "projet"
        | "automatisation"
        | "patterns"
        | "infra"
        | "securite"
        | "tests"
      frequence_recurrence: "quotidien" | "hebdomadaire" | "mensuel" | "annuel"
      habitude_type: "boolean" | "streak" | "quantifiee"
      moment_repas: "petit_dej" | "dejeuner" | "diner" | "collation"
      note_type: "texte" | "checklist"
      priorite_tache: "aucune" | "basse" | "moyenne" | "haute"
      recette_source: "manuel" | "hellofresh"
      unite_mesure: "g" | "ml" | "piece"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      categorie_skill: [
        "dev",
        "design",
        "produit",
        "livraison",
        "contenu",
        "langages",
        "orchestration",
        "projet",
        "automatisation",
        "patterns",
        "infra",
        "securite",
        "tests",
      ],
      frequence_recurrence: ["quotidien", "hebdomadaire", "mensuel", "annuel"],
      habitude_type: ["boolean", "streak", "quantifiee"],
      moment_repas: ["petit_dej", "dejeuner", "diner", "collation"],
      note_type: ["texte", "checklist"],
      priorite_tache: ["aucune", "basse", "moyenne", "haute"],
      recette_source: ["manuel", "hellofresh"],
      unite_mesure: ["g", "ml", "piece"],
    },
  },
} as const
